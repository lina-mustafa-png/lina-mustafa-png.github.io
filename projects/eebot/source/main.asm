;******************************************************************************
; COE538 Microprocessor Systems - Lab Project: Robot Guidance Challenge
; guidance.asm
; Target: Freescale HCS12 (MC9S12C32) on eebot v2 Platform, 24 MHz E-clock
;
; CALIBRATED TO MEASURED SENSOR DATA:
;   - All white: A=$3D, B=$4A, C=$5A, D=$46, E=$7C  (V=9.6 V)
;   - Centered:  A=$D3, B=$4A, C=$EA, D=$46, E=$79
;   - Right off: B=$BB, E=$7C | Left off: D=$E2, E=$7D
;
; KEY FIXES APPLIED:
;   1. EF_CENTER = $79 (measured centered on tape), EF_BAND = $06 ($73..$7F),
;      EF_HARD = $12 (<$67 or >$8B), gentle pulsed steering (10 ms nudge /
;      40 ms straight for mild drift, 50 ms for large drift) to stop overshoot.
;   2. TAPE_THRESH = $88, cleanly centered between max floor (C=$5A) and
;      min tape (B=$BB) so intersections are never missed or false-triggered.
;   3. JUNC_CONFIRM = 1 (was 2) so 0.75" cross-bars are never missed at speed
;      (ST_CLEAR still debounces junction exit to prevent galloping state).
;   4. Left-always rule (explore & backout): takes Left whenever JF_L=1,
;      only goes Straight if no Left turn is detected; increments CURR_INT
;      only in MODE_EXPLORE, saves corrected path in MAZE_SOL[], and reverses
;      MAZE_SOL[] in MODE_RETURN.
;   5. Two-phase pivot runs continuously at full speed while fast-scanning
;      only A and C (20 ms loop) so turns are crisp and never time out.
;   6. S-turn guardrail in STEER_ON_LINE recovers using B/D if A and C both
;      slip off a tight curve, plus 2-sample (20 ms) bumper debounce.
;
; LCD LAYOUT (20x2)
;   Line 1: Axx Bxx Cxx Dxx Vnn  (sensor hex values, battery in 0.1 V)
;   Line 2: Exx Ix Hx Mx Sc fr   (E/F hex, junction #, heading, mode, state,
;                                 live front/rear bumper indicators)
;   Heading: 0=N 1=E 2=S 3=W    Mode: 0=explore 1=back-out 2=return
;   State:   W wait  P press  F straight  L/R steer  A advance  B backup
;            r/l/U pivot right/left/180   H home (done)  D op stop/dest  E err
;******************************************************************************

            XDEF Entry, _Startup
            ABSENTRY Entry
            INCLUDE 'derivative.inc'

; =============================================================================
; 1. EQUATES & CALIBRATION CONSTANTS
; =============================================================================

; --- LCD Interface (Lab 5 4-bit mode: PB7..PB4, PJ6 = RS, PJ7 = E) -----------
LCD_CNTR      EQU PTJ
LCD_DAT       EQU PORTB
LCD_E         EQU $80
LCD_RS        EQU $40
CLEAR_HOME    EQU $01           ; Clear display, home cursor
INTERFACE     EQU $28           ; 4-bit interface, two lines, 5x8 font
CURSOR_OFF    EQU $0C           ; Display on, cursor off
SHIFT_OFF     EQU $06           ; Increment cursor, no shift
LCD_LINE1     EQU $80           ; DDRAM address, line 1
LCD_LINE2     EQU $C0           ; DDRAM address, line 2

; --- Motors, ALIVE LED, Guider (PORTT / PORTA) -------------------------------
PORT_MOTOR    EQU $10           ; PT4 port (left) motor enable
STAR_MOTOR    EQU $20           ; PT5 starboard (right) motor enable
BOTH_MOTORS   EQU $30
ALIVE_PIN     EQU $40           ; PT6 MPU ALIVE LED
DIR_MASK      EQU $03           ; PA1:PA0 = starboard/port direction (0 = FWD)
DIR_SPIN_L    EQU $01           ; Port REV, Starboard FWD -> spin left
DIR_SPIN_R    EQU $02           ; Port FWD, Starboard REV -> spin right
GUIDER_EN     EQU $20           ; PA5 guider LED enable

; --- CALIBRATION CONSTANTS ---------------------------------------------------
; Polarity: 1 = tape reads HIGHER than floor (measured: tape=$CD, floor<=$4E).
;           0 = tape reads LOWER than floor.
TAPE_HIGH     EQU 1
TAPE_THRESH   EQU $88           ; >= $88 = tape (floor max $5A, tape min $BB)
EF_CENTER     EQU $79           ; Measured E/F centered on black tape ($79)
EF_BAND       EQU $06           ; Wider straight deadband (+/-6): $73..$7F
EF_HARD       EQU $12           ; Full-turn threshold (+/-18): <$67 or >$8B
EF_LOW        EQU EF_CENTER-EF_BAND
EF_HIGH       EQU EF_CENTER+EF_BAND
EF_HARD_LOW   EQU EF_CENTER-EF_HARD
EF_HARD_HIGH  EQU EF_CENTER+EF_HARD
BUMP_THRESH   EQU $60           ; AN2/AN3 below this (~1.9 V) = bumper pressed

; --- Timing (TOF tick = 65536 * 8 / 24 MHz = 21.85 ms) -----------------------
ADV_TICKS     EQU 14            ; ~305 ms forward advance to center drive axle
BACK_TICKS    EQU 14            ; ~305 ms backup to clear dead-end block cleanly
TURN90_BLIND  EQU 10            ; ~220 ms blind spin before seeking new line
TURN180_BLIND EQU 22            ; ~480 ms blind spin before seeking line
PIVOT_MAX     EQU 220           ; ~4.8 s pivot time-out -> error halt
JUNC_CONFIRM  EQU 1             ; Immediate confirm (ST_CLEAR handles exit)
CLEAR_CONFIRM EQU 2             ; Consecutive floor scans to exit junction
OFFLINE_STOP  EQU 8             ; Consecutive off-tape scans to stop at START

; --- Compass Headings (clockwise, modulo 4) ----------------------------------
DIR_NORTH     EQU 0
DIR_EAST      EQU 1
DIR_SOUTH     EQU 2
DIR_WEST      EQU 3

; --- Turn Codes = (new heading - old heading) mod 4 --------------------------
TURN_NONE     EQU 0
TURN_RIGHT    EQU 1
TURN_180      EQU 2
TURN_LEFT     EQU 3

; --- Finite State Machine States ---------------------------------------------
ST_WAIT_PRESS EQU 0             ; Waiting for front bumper press (start)
ST_WAIT_REL   EQU 1             ; Waiting for front bumper release
ST_TRACK      EQU 2             ; Line following, checking bumpers/junctions
ST_ADVANCE    EQU 3             ; Driving forward to put axle over junction
ST_BACKUP     EQU 4             ; Reversing briefly off dead-end barrier
ST_PIVOT      EQU 5             ; Spinning 90 or 180 deg in place
ST_CLEAR      EQU 6             ; Leaving junction (prevents galloping state)
ST_HALTED     EQU 7             ; Stopped

; --- Navigation Modes --------------------------------------------------------
MODE_EXPLORE  EQU 0             ; Forward exploration
MODE_BACKOUT  EQU 1             ; Returning from dead end
MODE_RETURN   EQU 2             ; Returning to START

ARRAY_LEN     EQU 256           ; MAZE_SOL entries: one per CURR_INT value
                                ; (0..255), so no junction limit is needed

; =============================================================================
; 2. WORKING STORAGE (RAM)
; =============================================================================
            ORG $3850
VAR_START   EQU *

TOF_COUNTER RMB 1               ; +1 every timer overflow (21.85 ms)
CRNT_STATE  RMB 1               ; ST_*
NAV_MODE    RMB 1               ; MODE_*
STEER_CHAR  RMB 1               ; Status character shown on LCD
DISP_COUNT  RMB 1               ; LCD refresh divider
STEER_TICKS RMB 1               ; 10 ms sub-ticks remaining in steering pulse

SENSOR_LINE RMB 1               ; E/F (contiguous sensor array)
SENSOR_BOW  RMB 1               ; A
SENSOR_PORT RMB 1               ; B
SENSOR_MID  RMB 1               ; C
SENSOR_STBD RMB 1               ; D
SENSOR_NUM  RMB 1
SENSOR_TMP  RMB 1

BUMP_FRONT  RMB 1               ; 1 = debounced front bumper pressed
BUMP_REAR   RMB 1               ; 1 = debounced rear bumper pressed
FRONT_CNT   RMB 1               ; Debounce counter for front bumper
REAR_CNT    RMB 1               ; Debounce counter for rear bumper
REAR_LATCH  RMB 1               ; 1 = rear bumper tap pending
BATT_V10    RMB 1               ; Battery voltage in 0.1 V

TURN_ACTION RMB 1               ; TURN_* of active pivot
EXIT_HDG    RMB 1               ; Chosen exit heading from junction
ADV_START   RMB 1               ; TOF snapshot at start of advance
BK_START    RMB 1               ; TOF snapshot at start of backup
PV_START    RMB 1               ; TOF snapshot at start of pivot
PV_BLIND    RMB 1               ; Blind-spin duration (TURN90_BLIND / TURN180_BLIND)
PV_PHASE    RMB 1               ; 0 = blind, 1 = clear old line, 2 = seek new line
JUNC_CNT    RMB 1               ; Junction debounce counter
CLEAR_CNT   RMB 1               ; Junction-clear debounce counter
OFFLINE_CNT RMB 1               ; Off-tape counter for auto-stop at START
JF_L        RMB 1               ; Left branch seen (B)
JF_R        RMB 1               ; Right branch seen (D)
JF_S        RMB 1               ; Straight continues

CURR_HEADING RMB 1              ; Current absolute heading (0..3)
CURR_INT    RMB 1               ; Current junction index (0 = before #1)
MAZE_SOL    RMB ARRAY_LEN       ; Exit heading per junction (index 0 = entry)
VAR_END     EQU *

; =============================================================================
; 3. INITIALISATION AND MAIN LOOP
; =============================================================================
            ORG $4000
Entry:
_Startup:
            SEI
            LDS   #$4000

            LDX   #VAR_START        ; Zero all RAM variables
INIT_CLR    CLR   1,X+
            CPX   #VAR_END
            BNE   INIT_CLR

            MOVB  #DIR_EAST,CURR_HEADING    ; Robot starts facing East
            MOVB  #DIR_EAST,MAZE_SOL        ; MAZE_SOL[0] = entry heading
            MOVB  #MODE_EXPLORE,NAV_MODE
            MOVB  #ST_WAIT_PRESS,CRNT_STATE
            MOVB  #'W',STEER_CHAR

            BSET  DDRA,$3F          ; PA0..PA5 outputs (motor dir, guider)
            BCLR  PORTA,DIR_MASK    ; Both motors forward
            BSET  PORTA,GUIDER_EN   ; Guider LEDs ON
            BSET  DDRT,$70          ; PT4..PT5 motors, PT6 ALIVE outputs
            BCLR  PTT,BOTH_MOTORS   ; Motors OFF
            BCLR  PTT,ALIVE_PIN

            JSR   initAD
            JSR   initLCD
            JSR   ENABLE_TOF
            CLI

MAIN        LDAA  PTT               ; ALIVE heartbeat
            EORA  #ALIVE_PIN
            STAA  PTT
            JSR   READ_SENSORS      ; Guider + bumpers + battery
            JSR   NAV_STATE_MACHINE
            LDAA  CRNT_STATE
            CMPA  #ST_HALTED
            BEQ   MAIN_STOPPED
            CMPA  #ST_PIVOT         ; Do not block line acquisition during spin
            BEQ   MAIN
            INC   DISP_COUNT
            LDAA  DISP_COUNT
            CMPA  #4                ; Update LCD every 4th scan (~200 ms)
            BLO   MAIN
            CLR   DISP_COUNT
            JSR   DISPLAY_STATUS
            BRA   MAIN

MAIN_STOPPED
            CLR   STEER_TICKS
            BCLR  PTT,BOTH_MOTORS
            JSR   DISPLAY_STATUS    ; Freeze final state on LCD
STOP_LOOP   LDAA  PTT               ; Keep ALIVE blinking while halted
            EORA  #ALIVE_PIN
            STAA  PTT
            LDY   #200
            JSR   del_50us
            BRA   STOP_LOOP

; =============================================================================
; 4. NAVIGATION STATE MACHINE
; =============================================================================
NAV_STATE_MACHINE
            LDAA  CRNT_STATE
            CMPA  #ST_WAIT_PRESS
            BEQ   NSM_WP
            CMPA  #ST_WAIT_REL
            BEQ   NSM_WR
            CMPA  #ST_TRACK
            BEQ   NSM_TR
            CMPA  #ST_ADVANCE
            BEQ   NSM_AD
            CMPA  #ST_BACKUP
            BEQ   NSM_BK
            CMPA  #ST_PIVOT
            BEQ   NSM_PV
            CMPA  #ST_CLEAR
            BEQ   NSM_CL
            RTS
NSM_WP      JMP   FSM_WAIT_PRESS
NSM_WR      JMP   FSM_WAIT_RELEASE
NSM_TR      JMP   FSM_TRACK
NSM_AD      JMP   FSM_ADVANCE
NSM_BK      JMP   FSM_BACKUP
NSM_PV      JMP   FSM_PIVOT
NSM_CL      JMP   FSM_CLEAR

; --- STATE 0: Wait for Front Bumper Press ---
FSM_WAIT_PRESS
            CLR   STEER_TICKS
            BCLR  PTT,BOTH_MOTORS
            LDAA  BUMP_FRONT
            BEQ   FWP_EXIT
            MOVB  #ST_WAIT_REL,CRNT_STATE
            MOVB  #'P',STEER_CHAR
FWP_EXIT    RTS

; --- STATE 1: Wait for Bumper Release, Start Tracking ---
FSM_WAIT_RELEASE
            CLR   STEER_TICKS
            LDAA  BUMP_FRONT
            BNE   FWR_EXIT
            CLR   REAR_LATCH
            CLR   JUNC_CNT
            CLR   OFFLINE_CNT
            MOVB  #ST_TRACK,CRNT_STATE
            MOVB  #'F',STEER_CHAR
FWR_EXIT    RTS

; --- STATE 2: Track Line, Supervise Bumpers, Detect Junctions ---
FSM_TRACK
            JSR   CHECK_BUMPERS
            LDAA  CRNT_STATE
            CMPA  #ST_TRACK
            BNE   FT_EXIT

            ; Auto-stop at START if returning with CURR_INT == 0 and off tape
            LDAA  NAV_MODE
            CMPA  #MODE_RETURN
            BNE   FT_CHK_JUNC
            LDAA  CURR_INT
            BNE   FT_CHK_JUNC
            JSR   ANY_ON_TAPE
            BNE   FT_RST_OFF
            INC   OFFLINE_CNT
            LDAA  OFFLINE_CNT
            CMPA  #OFFLINE_STOP
            BLO   FT_CHK_JUNC
            MOVB  #'H',STEER_CHAR
            JMP   HALT_ROBOT
FT_RST_OFF  CLR   OFFLINE_CNT

FT_CHK_JUNC
            ; Require A or C on tape AND B or D on tape
            LDAA  SENSOR_MID
            CMPA  #TAPE_THRESH
            BHS   FT_OUTRIG
            LDAA  SENSOR_BOW
            CMPA  #TAPE_THRESH
            BLO   FT_NO_JUNC
FT_OUTRIG   LDAA  SENSOR_PORT
            CMPA  #TAPE_THRESH
            BHS   FT_SEEN
            LDAA  SENSOR_STBD
            CMPA  #TAPE_THRESH
            BHS   FT_SEEN
FT_NO_JUNC  CLR   JUNC_CNT
FT_STEER    JSR   STEER_ON_LINE
FT_EXIT     RTS

FT_SEEN     INC   JUNC_CNT
            LDAA  JUNC_CNT
            CMPA  #JUNC_CONFIRM
            BLO   FT_STEER
            CLR   JUNC_CNT
            CLR   STEER_TICKS
            CLR   JF_L
            CLR   JF_R
            CLR   JF_S
            JSR   LATCH_BRANCHES
            MOVB  TOF_COUNTER,ADV_START
            MOVB  #ST_ADVANCE,CRNT_STATE
            BCLR  PORTA,DIR_MASK    ; Drive straight square across junction
            BSET  PTT,BOTH_MOTORS
            MOVB  #'A',STEER_CHAR
            RTS

; --- STATE 3: Advance Drive Axle Over Junction Center ---
FSM_ADVANCE
            CLR   STEER_TICKS
            BCLR  PORTA,DIR_MASK    ; Straight forward (avoids T-bar skew)
            BSET  PTT,BOTH_MOTORS
            MOVB  #'A',STEER_CHAR
            JSR   LATCH_BRANCHES
            LDAA  TOF_COUNTER
            SUBA  ADV_START
            CMPA  #ADV_TICKS
            BLO   FAD_EXIT

            BCLR  PTT,BOTH_MOTORS
            LDAA  JF_L              ; Every junction has 2 exits:
            BEQ   FAD_HAS_S         ; - Only R latched => must be S + R
            LDAA  JF_R
            BNE   FAD_DECIDE        ; - Both L & R latched => T-bar (no S)
FAD_HAS_S   MOVB  #1,JF_S           ; - Only L or only R latched => has S
FAD_DECIDE  JSR   DECIDE_EXIT
            LDAA  CRNT_STATE
            CMPA  #ST_ADVANCE
            BNE   FAD_EXIT          ; Halted on error

            LDAA  EXIT_HDG
            SUBA  CURR_HEADING
            ANDA  #$03
            STAA  TURN_ACTION
            BEQ   FAD_STRAIGHT
            JSR   START_PIVOT
            RTS
FAD_STRAIGHT
            CLR   CLEAR_CNT
            MOVB  #ST_CLEAR,CRNT_STATE
            MOVB  #'F',STEER_CHAR
FAD_EXIT    RTS

; --- STATE 4: Brief Backup from Dead-End Barrier ---
FSM_BACKUP
            CLR   STEER_TICKS
            BSET  PORTA,DIR_MASK    ; Both motors REVERSE
            BSET  PTT,BOTH_MOTORS
            LDAA  TOF_COUNTER
            SUBA  BK_START
            CMPA  #BACK_TICKS
            BLO   FBK_EXIT
            BCLR  PTT,BOTH_MOTORS
            BCLR  PORTA,DIR_MASK
            JSR   START_PIVOT
FBK_EXIT    RTS

; --- STATE 5: Three-Phase Pivot (Blind -> Clear Old Line -> Lock New Line) ---
FSM_PIVOT
            CLR   STEER_TICKS
            LDAA  TOF_COUNTER
            SUBA  PV_START
            CMPA  #PIVOT_MAX
            BLO   FPV_RUN
            JMP   ERROR_HALT
FPV_RUN     BSET  PTT,BOTH_MOTORS   ; Smooth full-speed spin (no stutter)
            LDAA  PV_PHASE
            BEQ   FPV_BLIND
            CMPA  #1
            BEQ   FPV_CLR_OLD
            ; Phase 2: Stop as soon as A or C acquires the new line
            LDAA  SENSOR_BOW
            CMPA  #TAPE_THRESH
            BHS   FPV_LOCKED
            LDAA  SENSOR_MID
            CMPA  #TAPE_THRESH
            BLO   FPV_EXIT
FPV_LOCKED  BCLR  PTT,BOTH_MOTORS
            BCLR  PORTA,DIR_MASK
            LDAA  CURR_HEADING
            ADDA  TURN_ACTION
            ANDA  #$03
            STAA  CURR_HEADING
            CLR   REAR_LATCH
            CLR   CLEAR_CNT
            CLR   OFFLINE_CNT
            MOVB  #ST_CLEAR,CRNT_STATE
            MOVB  #'F',STEER_CHAR
            RTS
FPV_BLIND   ; Phase 0: Spin blind at least PV_BLIND ticks
            LDAA  TOF_COUNTER
            SUBA  PV_START
            CMPA  PV_BLIND
            BLO   FPV_EXIT
            MOVB  #1,PV_PHASE
FPV_CLR_OLD ; Phase 1: Confirm both A & C left old line (< TAPE_THRESH)
            LDAA  SENSOR_BOW
            CMPA  #TAPE_THRESH
            BHS   FPV_EXIT
            LDAA  SENSOR_MID
            CMPA  #TAPE_THRESH
            BHS   FPV_EXIT
            MOVB  #2,PV_PHASE
FPV_EXIT    RTS

; --- STATE 6: Clear Junction Outriggers (Prevents Galloping State) ---
FSM_CLEAR
            JSR   CHECK_BUMPERS
            LDAA  CRNT_STATE
            CMPA  #ST_CLEAR
            BNE   FC_EXIT
            JSR   STEER_ON_LINE
            ; A AND C on tape with E/F not saturated = square on the new line,
            ; so B or D on tape now is a NEW junction just ahead (e.g. the one
            ; right after #5): handle it instead of driving past. The E/F test
            ; matters: just after a turn the robot can overshoot so the
            ; outside outrigger (D on a left turn) clips the edge of the new
            ; line while A and C are still on it. That is a ~1 cm offset, which
            ; puts one of E/F fully on tape and saturates E/F, so it is not
            ; counted as a second junction.
            LDAA  SENSOR_BOW
            CMPA  #TAPE_THRESH
            BLO   FC_OLD
            LDAA  SENSOR_MID
            CMPA  #TAPE_THRESH
            BLO   FC_OLD
            LDAA  SENSOR_LINE
            CMPA  #EF_HARD_LOW
            BLO   FC_OLD
            CMPA  #EF_HARD_HIGH
            BHI   FC_OLD
            LDAA  SENSOR_PORT
            CMPA  #TAPE_THRESH
            BHS   FC_NEW
            LDAA  SENSOR_STBD
            CMPA  #TAPE_THRESH
            BHS   FC_NEW
FC_OLD      LDAA  SENSOR_PORT
            CMPA  #TAPE_THRESH
            BHS   FC_BUSY
            LDAA  SENSOR_STBD
            CMPA  #TAPE_THRESH
            BHS   FC_BUSY
            INC   CLEAR_CNT
            LDAA  CLEAR_CNT
            CMPA  #CLEAR_CONFIRM
            BLO   FC_EXIT
            CLR   JUNC_CNT
            MOVB  #ST_TRACK,CRNT_STATE
            RTS
FC_BUSY     CLR   CLEAR_CNT
FC_EXIT     RTS
FC_NEW      CLR   JUNC_CNT
            JMP   FT_SEEN           ; Same as a junction found while tracking

; =============================================================================
; 5. NAVIGATION SUBROUTINES
; =============================================================================

;------------------------------------------------------------------------------
; ANY_ON_TAPE - Checks if any of A, B, C, D is currently over tape.
; Passed:  None
; Returns: ACCA = 1 if any of A..D >= TAPE_THRESH, else 0 (Z flag updated).
;------------------------------------------------------------------------------
ANY_ON_TAPE
            LDAA  SENSOR_BOW
            CMPA  #TAPE_THRESH
            BHS   AOT_YES
            LDAA  SENSOR_MID
            CMPA  #TAPE_THRESH
            BHS   AOT_YES
            LDAA  SENSOR_PORT
            CMPA  #TAPE_THRESH
            BHS   AOT_YES
            LDAA  SENSOR_STBD
            CMPA  #TAPE_THRESH
            BHS   AOT_YES
            CLRA
            RTS
AOT_YES     LDAA  #1
            RTS

;------------------------------------------------------------------------------
; CHECK_BUMPERS - Handles rear destination tap and front dead-end collision.
; Passed:  REAR_LATCH, BUMP_FRONT, NAV_MODE, CURR_INT
; Returns: Updates NAV_MODE / CRNT_STATE on bumper events.
;------------------------------------------------------------------------------
CHECK_BUMPERS
            LDAA  REAR_LATCH
            BEQ   CB_FRONT
            CLR   REAR_LATCH
            LDAA  NAV_MODE
            CMPA  #MODE_EXPLORE
            BNE   CB_REAR_2
            MOVB  #MODE_RETURN,NAV_MODE
            MOVB  #TURN_180,TURN_ACTION
            JMP   START_PIVOT
CB_REAR_2   CMPA  #MODE_RETURN
            BNE   CB_FRONT          ; Ignore rear tap during back-out
            MOVB  #'D',STEER_CHAR
            JMP   HALT_ROBOT

CB_FRONT    LDAA  BUMP_FRONT
            BEQ   CB_EXIT
            LDAA  NAV_MODE
            CMPA  #MODE_EXPLORE
            BEQ   CB_DEAD_END
            CMPA  #MODE_RETURN
            BNE   CB_ERR
            LDAA  CURR_INT          ; Front bump during return only legal at START
            BNE   CB_ERR
            MOVB  #'H',STEER_CHAR
            JMP   HALT_ROBOT
CB_DEAD_END LDAA  CURR_INT
            BEQ   CB_ERR            ; Dead end before first junction
            CLR   STEER_TICKS
            BCLR  PTT,BOTH_MOTORS
            MOVB  #MODE_BACKOUT,NAV_MODE
            MOVB  #TURN_180,TURN_ACTION
            MOVB  TOF_COUNTER,BK_START
            BSET  PORTA,DIR_MASK    ; Start brief backup to clear block
            BSET  PTT,BOTH_MOTORS
            MOVB  #ST_BACKUP,CRNT_STATE
            MOVB  #'B',STEER_CHAR
            RTS
CB_ERR      JMP   ERROR_HALT
CB_EXIT     RTS

;------------------------------------------------------------------------------
; LATCH_BRANCHES - Latches outriggers B (left) and D (right) while advancing.
; Passed:  SENSOR_PORT, SENSOR_STBD
; Returns: Sets JF_L / JF_R = 1 when detected.
;------------------------------------------------------------------------------
LATCH_BRANCHES
            LDAA  SENSOR_PORT
            CMPA  #TAPE_THRESH
            BLO   LB_STBD
            MOVB  #1,JF_L
LB_STBD     LDAA  SENSOR_STBD
            CMPA  #TAPE_THRESH
            BLO   LB_EXIT
            MOVB  #1,JF_R
LB_EXIT     RTS

;------------------------------------------------------------------------------
; DECIDE_EXIT - Chooses exit heading & updates MAZE_SOL[].
;   - MODE_EXPLORE: increments CURR_INT; takes Left if JF_L=1, else Straight.
;   - MODE_BACKOUT: keeps CURR_INT unchanged; takes Left if JF_L=1, else
;                   Straight, overwrites MAZE_SOL[CURR_INT], resumes explore.
;   - MODE_RETURN:  reverses MAZE_SOL[CURR_INT-1] (+2 mod 4) and decrements.
; Passed:  NAV_MODE, CURR_INT, CURR_HEADING, JF_L
; Returns: EXIT_HDG (updates MAZE_SOL / CURR_INT / NAV_MODE)
;------------------------------------------------------------------------------
DECIDE_EXIT
            LDAA  NAV_MODE
            CMPA  #MODE_RETURN
            BEQ   DE_RETURN
            CMPA  #MODE_BACKOUT
            BEQ   DE_BACKOUT

            ; MODE_EXPLORE: new intersection -> increment CURR_INT (no limit;
            ; MAZE_SOL has an entry for every 8-bit value of CURR_INT)
            INC   CURR_INT
            BRA   DE_PICK_LEFT

DE_BACKOUT  ; Returning from wall -> keep CURR_INT unchanged, resume explore
            LDAA  CURR_INT
            BNE   DEB_OK
            JMP   ERROR_HALT
DEB_OK      MOVB  #MODE_EXPLORE,NAV_MODE

DE_PICK_LEFT
            ; Rule: Always take Left if detected (JF_L=1); else go Straight.
            LDAA  JF_L
            BEQ   DE_STRAIGHT
            LDAA  CURR_HEADING
            ADDA  #TURN_LEFT
            ANDA  #$03
            BRA   DE_SAVE
DE_STRAIGHT LDAA  CURR_HEADING
DE_SAVE     STAA  EXIT_HDG
            LDAB  CURR_INT
            LDX   #MAZE_SOL
            STAA  B,X
            RTS

DE_RETURN   LDAB  CURR_INT
            BNE   DER_OK
            JMP   ERROR_HALT
DER_OK      DECB
            LDX   #MAZE_SOL
            LDAA  B,X
            ADDA  #2
            ANDA  #$03
            STAA  EXIT_HDG
            DEC   CURR_INT
            RTS

;------------------------------------------------------------------------------
; START_PIVOT - Initiates a pivot (TURN_ACTION: 1=Right, 2=180, 3=Left).
; Passed:  TURN_ACTION
; Returns: Enters ST_PIVOT with blind-spin duration set.
;------------------------------------------------------------------------------
START_PIVOT
            CLR   STEER_TICKS
            BCLR  PTT,BOTH_MOTORS
            BCLR  PORTA,DIR_MASK
            LDAA  TURN_ACTION
            CMPA  #TURN_LEFT
            BEQ   SP_LEFT
            CMPA  #TURN_RIGHT
            BEQ   SP_RIGHT
            MOVB  #'U',STEER_CHAR
            MOVB  #TURN180_BLIND,PV_BLIND
            BSET  PORTA,DIR_SPIN_R
            BRA   SP_GO
SP_RIGHT    MOVB  #'r',STEER_CHAR
            MOVB  #TURN90_BLIND,PV_BLIND
            BSET  PORTA,DIR_SPIN_R
            BRA   SP_GO
SP_LEFT     MOVB  #'l',STEER_CHAR
            MOVB  #TURN90_BLIND,PV_BLIND
            BSET  PORTA,DIR_SPIN_L
SP_GO       MOVB  TOF_COUNTER,PV_START
            CLR   PV_PHASE
            MOVB  #ST_PIVOT,CRNT_STATE
            JSR   DISPLAY_STATUS    ; Show r/l/U on LCD before fast spin
            BSET  PTT,BOTH_MOTORS
            RTS

;------------------------------------------------------------------------------
; STEER_ON_LINE - Pulsed closed-loop E/F line follower + B/D curve guardrail.
;   - If A and C both lost the line (tight S-turn), recover using B or D.
;   - Inside EF_LOW..EF_HIGH ($73..$7F): both motors ON continuously.
;   - Mild drift ($67..$72 or $80..$8B): 10 ms turn nudge + 40 ms straight.
;   - Large drift (<$67 or >$8B): full 50 ms turn.
; Passed:  SENSOR_LINE, SENSOR_BOW, SENSOR_MID, SENSOR_PORT, SENSOR_STBD
; Returns: Updates motor enables, STEER_CHAR, and STEER_TICKS.
;------------------------------------------------------------------------------
STEER_ON_LINE
            BCLR  PORTA,DIR_MASK
            CLR   STEER_TICKS
            LDAA  SENSOR_BOW        ; If A or C is on tape, use E/F tracker
            CMPA  #TAPE_THRESH
            BHS   SOL_EF
            LDAA  SENSOR_MID
            CMPA  #TAPE_THRESH
            BHS   SOL_EF
            LDAA  SENSOR_PORT       ; A & C off tape: recover if B or D sees it
            CMPA  #TAPE_THRESH
            BHS   SOL_HARD_L
            LDAA  SENSOR_STBD
            CMPA  #TAPE_THRESH
            BHS   SOL_HARD_R
SOL_EF      LDAA  SENSOR_LINE
            CMPA  #EF_LOW
            BLO   SOL_LEFT
            CMPA  #EF_HIGH
            BHI   SOL_RIGHT
            MOVB  #'F',STEER_CHAR
            BSET  PTT,BOTH_MOTORS
            RTS
SOL_LEFT    MOVB  #'L',STEER_CHAR
            BSET  PTT,STAR_MOTOR
            BCLR  PTT,PORT_MOTOR
            LDAB  #1                ; Gentle 10 ms steer nudge (40 ms straight)
            CMPA  #EF_HARD_LOW
            BHS   SOL_SET
SOL_HARD_L  MOVB  #'L',STEER_CHAR
            BSET  PTT,STAR_MOTOR
            BCLR  PTT,PORT_MOTOR
            LDAB  #5                ; Strong 50 ms steer for sharp curve
            BRA   SOL_SET
SOL_RIGHT   MOVB  #'R',STEER_CHAR
            BSET  PTT,PORT_MOTOR
            BCLR  PTT,STAR_MOTOR
            LDAB  #1                ; Gentle 10 ms steer nudge (40 ms straight)
            CMPA  #EF_HARD_HIGH
            BLS   SOL_SET
SOL_HARD_R  MOVB  #'R',STEER_CHAR
            BSET  PTT,PORT_MOTOR
            BCLR  PTT,STAR_MOTOR
            LDAB  #5                ; Strong 50 ms steer for sharp curve
SOL_SET     STAB  STEER_TICKS
            RTS

ERROR_HALT  MOVB  #'E',STEER_CHAR
HALT_ROBOT  CLR   STEER_TICKS
            BCLR  PTT,BOTH_MOTORS
            MOVB  #ST_HALTED,CRNT_STATE
            RTS

; =============================================================================
; 6. SENSOR & BATTERY ACQUISITION
; =============================================================================

;------------------------------------------------------------------------------
; READ_SENSORS - Scans all 5 guider sensors (10 ms each), bumpers, battery.
;                During ST_PIVOT, fast-scans only A and C (20 ms total).
;                During ST_ADVANCE, fast-scans only B and D (20 ms total).
; Passed:  CRNT_STATE, STEER_TICKS
; Returns: SENSOR_LINE..SENSOR_STBD, BUMP_FRONT, BUMP_REAR, REAR_LATCH, BATT_V10
;------------------------------------------------------------------------------
READ_SENSORS
            LDAA  CRNT_STATE
            CMPA  #ST_PIVOT
            BNE   RS_CHK_ADV
            LDAA  #1                ; Fast pivot scan: A (1) and C (3) only
            JSR   READ_ONE_SENS
            STAA  SENSOR_BOW
            LDAA  #3
            JSR   READ_ONE_SENS
            STAA  SENSOR_MID
            RTS
RS_CHK_ADV  CMPA  #ST_ADVANCE
            BNE   RS_ALL
            LDAA  #2                ; Fast advance scan: B (2) and D (4) only
            JSR   READ_ONE_SENS
            STAA  SENSOR_PORT
            LDAA  #4
            JSR   READ_ONE_SENS
            STAA  SENSOR_STBD
            RTS

RS_ALL      CLR   SENSOR_NUM
            LDX   #SENSOR_LINE
RS_LOOP     LDAA  SENSOR_NUM
            JSR   READ_ONE_SENS
            STAA  0,X
            JSR   SCAN_BUMPERS      ; Sample bumpers after every sensor (preserves X)
            CPX   #SENSOR_STBD
            BEQ   RS_DONE
            INC   SENSOR_NUM
            INX
            BRA   RS_LOOP
RS_DONE     JSR   READ_BATT
            RTS

;------------------------------------------------------------------------------
; READ_ONE_SENS - Selects sensor ACCA, waits 10 ms, ends STEER_TICKS, reads AN1.
; Passed:  ACCA = sensor number (0..4)
; Returns: ACCA = sensor reading (preserves X)
;------------------------------------------------------------------------------
READ_ONE_SENS
            JSR   SELECT_SENSOR
            LDY   #200              ; 10 ms CdS settling delay
            JSR   del_50us
            LDAA  STEER_TICKS       ; End steering pulse after N x 10 ms slots
            BEQ   ROS_AD
            DEC   STEER_TICKS
            BNE   ROS_AD
            BSET  PTT,BOTH_MOTORS
ROS_AD      LDAA  #%10000001        ; Right-justified, single, channel AN1
            STAA  ATDCTL5
            BRCLR ATDSTAT0,$80,*
            LDAA  ATDDR0L
            LDAB  #TAPE_HIGH
            BNE   ROS_DONE
            COMA                    ; Invert if bright tape on dark tile
ROS_DONE    RTS

SELECT_SENSOR
            PSHA
            LDAA  PORTA
            ANDA  #%11100011        ; Preserve PA0..PA1 motors and PA5 LEDs
            STAA  SENSOR_TMP
            PULA
            ASLA
            ASLA
            ANDA  #%00011100
            ORAA  SENSOR_TMP
            STAA  PORTA
            RTS

;------------------------------------------------------------------------------
; SCAN_BUMPERS - Reads AN2 (front) and AN3 (rear) with 2-sample debounce.
; Passed:  None
; Returns: BUMP_FRONT, BUMP_REAR, REAR_LATCH (preserves X)
;------------------------------------------------------------------------------
SCAN_BUMPERS
            MOVB  #$82,ATDCTL5      ; AN2 = bow bumper
            BRCLR ATDSTAT0,$80,*
            LDAA  ATDDR0L
            CMPA  #BUMP_THRESH
            BHS   SB_F_OFF
            LDAA  FRONT_CNT
            CMPA  #2
            BHS   SB_F_ON
            INC   FRONT_CNT
            LDAA  FRONT_CNT
            CMPA  #2
            BLO   SB_REAR
SB_F_ON     MOVB  #1,BUMP_FRONT
            BRA   SB_REAR
SB_F_OFF    CLR   FRONT_CNT
            CLR   BUMP_FRONT

SB_REAR     MOVB  #$83,ATDCTL5      ; AN3 = stern bumper
            BRCLR ATDSTAT0,$80,*
            LDAA  ATDDR0L
            CMPA  #BUMP_THRESH
            BHS   SB_R_OFF
            LDAA  REAR_CNT
            CMPA  #2
            BHS   SB_R_ON
            INC   REAR_CNT
            LDAA  REAR_CNT
            CMPA  #2
            BLO   SB_EXIT
SB_R_ON     MOVB  #1,BUMP_REAR
            MOVB  #1,REAR_LATCH
            RTS
SB_R_OFF    CLR   REAR_CNT
            CLR   BUMP_REAR
SB_EXIT     RTS

READ_BATT
            MOVB  #$80,ATDCTL5      ; AN0 = battery divider
            BRCLR ATDSTAT0,$80,*
            LDAB  ATDDR0L
            LDAA  #100
            MUL                     ; D = reading * 100
            LDX   #255
            IDIV                    ; X = D / 255
            XGDX
            ADDB  #6                ; +0.6 V diode drop
            STAB  BATT_V10
            RTS

initAD      MOVB  #$80,ATDCTL2      ; Power up ATD
            LDY   #1                ; 50 us wait
            JSR   del_50us
            MOVB  #$20,ATDCTL3      ; 4 conversions per sequence
            MOVB  #$97,ATDCTL4      ; 8-bit mode, 500 kHz @ 24 MHz E-clk
            RTS

; =============================================================================
; 7. LCD DISPLAY DRIVERS (LAB 5 4-BIT INTERFACE)
; =============================================================================
DISPLAY_STATUS
            LDAA  #LCD_LINE1
            JSR   cmd2LCD
            LDAA  #'A'
            LDX   #SENSOR_BOW
            JSR   PUT_FIELD
            JSR   PUT_SPACE
            LDAA  #'B'
            LDX   #SENSOR_PORT
            JSR   PUT_FIELD
            JSR   PUT_SPACE
            LDAA  #'C'
            LDX   #SENSOR_MID
            JSR   PUT_FIELD
            JSR   PUT_SPACE
            LDAA  #'D'
            LDX   #SENSOR_STBD
            JSR   PUT_FIELD
            JSR   PUT_SPACE
            LDAA  #'V'
            JSR   putcLCD
            LDAA  BATT_V10
            JSR   PUT_DEC           ; Always outputs 3 chars (exact 20-char line)

            LDAA  #LCD_LINE2
            JSR   cmd2LCD
            LDAA  #'E'
            LDX   #SENSOR_LINE
            JSR   PUT_FIELD
            JSR   PUT_SPACE
            LDAA  #'I'
            JSR   putcLCD
            LDAA  CURR_INT
            JSR   PUT_NIBBLE
            JSR   PUT_SPACE
            LDAA  #'H'
            JSR   putcLCD
            LDAA  CURR_HEADING
            JSR   PUT_NIBBLE
            JSR   PUT_SPACE
            LDAA  #'M'
            JSR   putcLCD
            LDAA  NAV_MODE
            JSR   PUT_NIBBLE
            JSR   PUT_SPACE
            LDAA  #'S'
            JSR   putcLCD
            LDAA  STEER_CHAR
            JSR   putcLCD
            JSR   PUT_SPACE
            LDAA  #'-'
            LDAB  BUMP_FRONT
            BEQ   DS_REAR
            LDAA  #'F'
DS_REAR     JSR   putcLCD
            LDAA  #'-'
            LDAB  BUMP_REAR
            BEQ   DS_END
            LDAA  #'R'
DS_END      JSR   putcLCD
            RTS

PUT_FIELD   JSR   putcLCD
            LDAA  0,X
            JSR   PUT_HEX
            RTS

PUT_SPACE   LDAA  #$20
            JSR   putcLCD
            RTS

PUT_HEX     PSHA
            LSRA
            LSRA
            LSRA
            LSRA
            JSR   PUT_NIBBLE
            PULA
            ANDA  #$0F
            JSR   PUT_NIBBLE
            RTS

PUT_NIBBLE  ANDA  #$0F
            CMPA  #10
            BLO   PN_DIG
            ADDA  #$37
            BRA   PN_OUT
PN_DIG      ADDA  #$30
PN_OUT      JSR   putcLCD
            RTS

PUT_DEC     CMPA  #100
            BLO   PD_UNDER100
            SUBA  #100
            PSHA
            LDAA  #'1'
            JSR   putcLCD
            PULA
            BSR   PD_TWO            ; 3 chars total ('1xx')
            RTS
PD_UNDER100 BSR   PD_TWO            ; 2 digits + trailing space ('xx ')
            LDAA  #$20
            JSR   putcLCD
            RTS
PD_TWO      TAB
            CLRA
            LDX   #10
            IDIV
            PSHB
            XGDX
            TBA
            ADDA  #$30
            JSR   putcLCD
            PULA
            ADDA  #$30
            JSR   putcLCD
            RTS

; --- Low-Level 4-Bit LCD Driver (matches Lab 5 / Step 2H) --------------------
initLCD     BSET  DDRB,$F0          ; PB7..PB4 outputs
            BSET  DDRJ,$C0          ; PJ7 = E, PJ6 = RS
            BCLR  LCD_CNTR,$C0
            LDY   #2000             ; 100 ms power-on wait
            JSR   del_50us
            LDAA  #INTERFACE        ; $28 = 4-bit, 2 lines
            JSR   cmd2LCD
            LDAA  #CURSOR_OFF
            JSR   cmd2LCD
            LDAA  #SHIFT_OFF
            JSR   cmd2LCD
            LDAA  #CLEAR_HOME
            JSR   cmd2LCD
            LDY   #40               ; 2 ms for clear
            JSR   del_50us
            RTS

cmd2LCD     BCLR  LCD_CNTR,LCD_RS
            JSR   dataMov
            RTS

putcLCD     BSET  LCD_CNTR,LCD_RS
            JSR   dataMov
            RTS

dataMov     BSET  LCD_CNTR,LCD_E
            STAA  LCD_DAT           ; Upper nibble
            NOP
            NOP
            BCLR  LCD_CNTR,LCD_E
            LSLA
            LSLA
            LSLA
            LSLA
            BSET  LCD_CNTR,LCD_E
            STAA  LCD_DAT           ; Lower nibble
            NOP
            NOP
            BCLR  LCD_CNTR,LCD_E
            LDY   #1                ; 50 us settle
            JSR   del_50us
            RTS

del_50us    PSHX
eloop       LDX   #300
iloop       NOP
            DBNE  X,iloop
            DBNE  Y,eloop
            PULX
            RTS

; =============================================================================
; 8. TIMER OVERFLOW & VECTORS
; =============================================================================
ENABLE_TOF  MOVB  #$80,TSCR1        ; Enable timer
            MOVB  #$80,TFLG2        ; Clear pending TOF
            MOVB  #$83,TSCR2        ; TOI enabled, /8 prescaler (~21.85 ms)
            RTS

TOF_ISR     INC   TOF_COUNTER
            MOVB  #$80,TFLG2
            RTI

            ORG   $FFDE
            DC.W  TOF_ISR
            ORG   $FFFE
            DC.W  Entry
            END