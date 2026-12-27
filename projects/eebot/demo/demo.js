"use strict";

/* =========================
   MAZE CONFIGURATION
========================= */

const nodes = {
    S: [64, 400],
    A: [230, 350],
    B: [410, 350],
    C: [650, 350],
    D: [650, 110],
    E: [410, 110],
    F: [92, 110],

    X1: [230, 232],
    X2: [410, 250],
    X3: [410, 200],
    X4: [714, 350],
    X5: [650, 53]
};

const definitions = [
    ["S", "A", [
        [64, 400],
        [96, 400],
        [119, 391],
        [142, 373],
        [166, 355],
        [188, 350],
        [230, 350]
    ]],

    ["A", "X1"],
    ["A", "B"],
    ["B", "X2"],
    ["B", "C"],
    ["C", "X4"],
    ["C", "D"],
    ["D", "X5"],
    ["D", "E"],
    ["E", "X3"],
    ["E", "F"]
];

const barriers = new Set([
    "X1", "X2", "X3", "X4", "X5"
]);

const junctions = new Set([
    "A", "B", "C", "D", "E"
]);

const labels = [
    "North",
    "East",
    "South",
    "West"
];

const shortHead = ["N", "E", "S", "W"];

const clamp = (n, a, b) =>
    Math.max(a, Math.min(b, n));

const angleFor = h =>
    (h - 1) * Math.PI / 2;

const compass = angle =>
    ((Math.round(angle / (Math.PI / 2)) + 1) % 4 + 4) % 4;

const graph = Object.fromEntries(
    Object.keys(nodes).map(k => [k, []])
);


/* =========================
   MAZE PATH CALCULATIONS
========================= */

function makeEdge(from, to, points, key) {

    const lengths = [0];

    for (let i = 1; i < points.length; i++) {

        lengths.push(
            lengths[i - 1] +
            Math.hypot(
                points[i][0] - points[i - 1][0],
                points[i][1] - points[i - 1][1]
            )
        );

    }

    return {
        from,
        to,
        points,
        lengths,
        length: lengths.at(-1),
        key,
        heading: compass(
            Math.atan2(
                points[1][1] - points[0][1],
                points[1][0] - points[0][0]
            )
        )
    };

}

const edges = definitions.map(([a, b, p]) => {

    const points = p || [nodes[a], nodes[b]];
    const key = a + "-" + b;

    const forward = makeEdge(a, b, points, key);

    graph[a].push(forward);

    graph[b].push(
        makeEdge(b, a, [...points].reverse(), key)
    );

    return forward;

});

function edgeBetween(a, b) {
    return graph[a].find(e => e.to === b);
}

function opposite(e) {
    return edgeBetween(e.to, e.from);
}

function pointAt(edge, d) {

    const n = clamp(d, 0, edge.length);

    let i = 1;

    while (
        i < edge.lengths.length - 1 &&
        edge.lengths[i] < n
    ) {
        i++;
    }

    const a = edge.points[i - 1];
    const b = edge.points[i];

    const t =
        (n - edge.lengths[i - 1]) /
        (edge.lengths[i] - edge.lengths[i - 1]);

    return {
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        angle: Math.atan2(
            b[1] - a[1],
            b[0] - a[0]
        )
    };

}


/* =========================
   SIMULATION CONFIGURATION
========================= */

const $ = id => document.getElementById(id);

const canvas = $("maze");
const ctx = canvas.getContext("2d");

const W = 760;
const H = 470;


// Minimum durations for important automatic transitions.
// Routine tracking continues at the selected speed.

const AUTO_PACING = {
    ST_WAIT_REL: 1500,
    ST_ADVANCE: 1800,
    ST_BACKUP: 650,
    ST_PIVOT: 1250,
    AT_DESTINATION: 2600
};


let mode;
let state;
let robot;
let route;
let motion;
let edge;
let distance;
let playing;
let automatic;
let visited;
let returned;

let clock = 0;
let lastFrame = 0;

let frontUntil = 0;
let rearUntil = 0;

let heading = 1;

const controlsAvailable = () =>
    ["ST_TRACK", "ST_CLEAR", "AT_DESTINATION"]
        .includes(state);


/* =========================
   MOVEMENT LOG
========================= */

function log(text) {

    const li = document.createElement("li");

    li.textContent = text;

    $("log").prepend(li);

    while ($("log").children.length > 7) {
        $("log").lastElementChild.remove();
    }

}


/* =========================
   STATE MANAGEMENT
========================= */

function setState(next, title, detail, record = true) {

    const previous = state;

    // Keep important decisions visible during routine
    // line tracking and junction clearing.

    const routine = automatic && (
        title === "Clearing the junction" ||

        (
            title === "Following the tape" &&
            previous !== "ST_WAIT_REL"
        ) ||

        title === "180° recovery pivot"
    );

    state = next;

    if (!routine) {

        $("decision").textContent = title;
        $("explanation").textContent = detail;

    }

    if (record) {
        log(title + " — " + detail);
    }

    updateUI();

}


/* =========================
   UPDATE INTERFACE
========================= */

function updateUI() {

    $("mode").textContent = "MODE_" + mode;

    $("state").textContent = state;

    $("junction").textContent = route.length;

    $("heading").textContent = labels[heading];

    $("memory").textContent =
        "[" +
        [
            "E",
            ...route.map(r =>
                r.outgoing
                    ? shortHead[r.outgoing.heading]
                    : "…"
            )
        ].join(", ") +
        "]";

    $("front").disabled = !(
        state === "ST_WAIT_PRESS" ||
        controlsAvailable()
    );

    $("rear").disabled = !controlsAvailable();

    $("pause").disabled = !motion;

    $("pause").textContent =
        playing ? "Ⅱ Pause" : "▶ Resume";

    $("hint").textContent =
        state === "ST_WAIT_PRESS"
            ? "Press the front bumper to begin a manual run."

        : state === "AT_DESTINATION"
            ? "Destination reached. Tap the rear bumper to begin the return path."

        : state === "ST_HALTED"
            ? "Run another demonstration or reset the maze."

        : controlsAvailable()
            ? mode === "RETURN"
                ? "Rear: operator stop. Front before home: error halt."

                : mode === "BACKOUT"
                    ? "Rear taps are ignored during dead-end recovery."

                    : "Try either bumper while tracking; barriers automatically simulate a front bump."

            : "The robot is performing a movement transition; bumper scanning resumes during tracking.";

}


/* =========================
   RESET SIMULATION
========================= */

function reset() {

    mode = "EXPLORE";
    state = "ST_WAIT_PRESS";
    heading = 1;

    robot = {
        x: nodes.S[0],
        y: nodes.S[1],
        angle: 0
    };

    route = [];

    motion = null;
    edge = null;

    distance = 0;

    playing = false;
    automatic = false;

    visited = new Set();
    returned = new Set();

    frontUntil = 0;
    rearUntil = 0;

    $("log").replaceChildren();

    setState(
        "ST_WAIT_PRESS",
        "Waiting to start",
        "The robot waits for a front bumper press and release before enabling its motors."
    );

    draw();

}

function resume() {

    playing = true;

    updateUI();

}

function halt(title, detail) {

    motion = null;
    playing = false;

    setState(
        "ST_HALTED",
        title,
        detail
    );

}

function error(detail) {

    halt(
        "Error halt",
        detail + " Both motors are disabled."
    );

}


/* =========================
   SMOOTH MOVEMENT TIMING
========================= */

function tween(ms, update, done) {

    motion = {
        elapsed: 0,

        duration: Math.max(1, ms),

        realElapsed: 0,

        minDuration: automatic
            ? (AUTO_PACING[state] || 0)
            : 0,

        update,
        done
    };

    resume();

}

function dwell(ms, done) {

    tween(
        ms,
        () => {},
        done
    );

}


/* =========================
   ROBOT MOVEMENT
========================= */

function move(
    e,
    start,
    end,
    next,
    title,
    detail,
    done,
    announce = true
) {

    edge = e;
    distance = start;

    const sample = pointAt(e, start);

    robot.x = sample.x;
    robot.y = sample.y;
    robot.angle = sample.angle;

    heading = compass(sample.angle);

    setState(
        next,
        title,
        detail,
        announce
    );

    tween(

        Math.abs(end - start) / 146 * 1000,

        t => {

            distance = start + (end - start) * t;

            const p = pointAt(e, distance);

            robot.x = p.x;
            robot.y = p.y;
            robot.angle = p.angle;

            heading = compass(p.angle);

        },

        done

    );

}


/* =========================
   ROBOT PIVOT
========================= */

function pivot(
    toAngle,
    done,
    title = "Pivot",
    detail = "One motor moves forward and the other reverses."
) {

    const from = robot.angle;

    let delta = (
        (
            (toAngle - from + Math.PI) %
            (Math.PI * 2) +
            Math.PI * 2
        ) %
        (Math.PI * 2)
    ) - Math.PI;

    // Firmware's 180-degree pivot is rightward.

    if (Math.abs(delta + Math.PI) < 0.01) {
        delta = Math.PI;
    }

    if (Math.abs(delta) < 0.01) {

        robot.angle = toAngle;

        heading = compass(toAngle);

        done();

        return;

    }

    setState(
        "ST_PIVOT",
        title,
        detail
    );

    tween(

        Math.abs(delta) / Math.PI * 800,

        t => {

            robot.angle = from + delta * t;

            heading = compass(robot.angle);

        },

        () => {

            robot.angle = toAngle;

            heading = compass(toAngle);

            done();

        }

    );

}


/* =========================
   TAPE FOLLOWING
========================= */

function track(e, fromDistance = 0, clear = false) {

    const finish = () => {

        if (mode === "RETURN") {

            returned.add(e.key);

        } else {

            visited.add(e.key);

        }

        arrive(e.to, e.from);

    };

    const go = from => move(

        e,
        from,
        e.length,

        "ST_TRACK",

        "Following the tape",

        mode === "RETURN"

            ? "Tracking the line back toward the previous stored junction."

            : mode === "BACKOUT"

                ? "Tracking back to the original junction."

                : "Both motors move forward when the line sensor is within its calibrated band.",

        finish,

        false

    );

    if (clear && e.length - fromDistance > 23) {

        move(

            e,

            fromDistance,

            fromDistance + 23,

            "ST_CLEAR",

            "Clearing the junction",

            "The outriggers must leave the intersection before the next junction can be counted.",

            () => go(fromDistance + 23)

        );

    } else {

        go(fromDistance);

    }

}


/* =========================
   SELECT JUNCTION EXIT
========================= */

function takeExit(e, detail) {

    if (!e) {

        error(
            "The left-or-straight rule cannot select a valid exit at this simulated junction."
        );

        return;

    }

    const target = angleFor(e.heading);

    const difference = Math.atan2(
        Math.sin(target - robot.angle),
        Math.cos(target - robot.angle)
    );

    if (automatic && Math.abs(difference) < 0.01) {

        setState(
            "ST_CLEAR",
            "Continuing straight",
            detail
        );

    }

    pivot(

        target,

        () => track(e, 0, true),

        "Turning to the selected exit",

        detail

    );

}

function pickLeft(node, incoming) {

    const left = (heading + 3) % 4;

    const possible = graph[node].filter(
        e => e.to !== incoming
    );

    return (

        possible.find(e => e.heading === left) ||

        possible.find(e => e.heading === heading) ||

        null

    );

}


/* =========================
   JUNCTION DETECTION
========================= */

function arrive(node, incoming) {

    // RETURN TO START

    if (node === "S") {

        if (mode === "RETURN") {

            halt(

                "Home reached",

                "The robot has returned to the start. The stored junction index is zero and the motors are stopped."

            );

        } else {

            error(
                "The robot reached the starting section unexpectedly."
            );

        }

        return;

    }


    // DEAD ENDS

    if (barriers.has(node)) {

        if (mode === "EXPLORE") {

            frontTap(true);

        } else {

            error(
                "A barrier was reached during " +
                mode.toLowerCase() +
                "."
            );

        }

        return;

    }


    // DESTINATION

    if (node === "F") {

        if (mode !== "EXPLORE") {

            error("Unexpected destination during " + mode.toLowerCase() + ".");

            return;

        }

        setState(

            "AT_DESTINATION",

            "Destination reached",

            automatic

                ? "The robot has reached the finish. The demonstration will simulate a rear bumper press to begin the return path."

                : "Tap the rear bumper to switch from exploration to return. The simulator holds at the finish so you can test the operator input."

        );

        if (automatic) {

            dwell(
                750,
                () => rearTap(true)
            );

        } else {

            playing = false;
            motion = null;

            updateUI();

        }

        return;

    }


    // JUNCTION VALIDATION

    if (!junctions.has(node)) {

        error("Unknown tape junction.");

        return;

    }

    setState(

        "ST_ADVANCE",

        "Junction detected",

        "The robot advances to center its axle and latches the left and right branch readings."

    );


    // Visual timing only: the physical firmware uses
    // timer overflows and sensor feedback.

    dwell(370, () => {


        // RETURN MODE

        if (mode === "RETURN") {

            const saved = route.at(-1);

            if (!saved || saved.node !== node) {

                error(
                    "The stored route does not match this junction."
                );

                return;

            }

            const exit = edgeBetween(
                node,
                saved.incoming
            );

            route.pop();

            takeExit(

                exit,

                "MAZE_SOL supplies the opposite of the previous heading; the junction index decreases."

            );

            return;

        }


        // EXPLORATION AND BACKOUT

        let entry;

        if (mode === "BACKOUT") {

            entry = route.at(-1);

            if (!entry || entry.node !== node) {

                error(
                    "The dead-end recovery did not reach the original junction."
                );

                return;

            }

            mode = "EXPLORE";

        } else {

            entry = {
                node,
                incoming,
                outgoing: null
            };

            route.push(entry);

        }

        const chosen = pickLeft(node, incoming);

        entry.outgoing = chosen;

        const isLeft = chosen &&
            chosen.heading === (heading + 3) % 4;

        takeExit(

            chosen,

            isLeft

                ? "A left branch is available: choose it and store its heading."

                : "No left branch is detected: continue straight and store the heading."

        );

    });

}


/* =========================
   START ROBOT
========================= */

function start(auto) {

    automatic = auto;

    frontUntil = clock + 550;

    setState(

        "ST_WAIT_REL",

        "Front bumper pressed",

        "The controller waits for the bumper to be released before starting."

    );

    dwell(

        420,

        () => track(edgeBetween("S", "A"))

    );

}


/* =========================
   FRONT BUMPER
========================= */

function frontTap(internal = false) {

    if (!internal && $("front").disabled) {
        return;
    }

    frontUntil = clock + 550;


    // BEGIN MANUAL RUN

    if (state === "ST_WAIT_PRESS") {

        start(false);

        return;

    }


    // FRONT CONTACT DURING RETURN

    if (mode === "RETURN") {

        if (
            route.length === 0 &&
            edge &&
            edge.to === "S"
        ) {

            halt(

                "Home bumper pressed",

                "Front contact in the final starting section stops the motors."

            );

        } else {

            error(

                "A front bumper press before reaching the starting section is an error in return mode."

            );

        }

        return;

    }


    // COLLISION VALIDATION

    if (mode === "BACKOUT") {

        error(
            "A second front collision during backout is an error."
        );

        return;

    }

    if (!route.length) {

        error(
            "A collision before the first junction has no stored junction to recover to."
        );

        return;

    }

    if (!edge) {

        error("No active tape segment.");

        return;

    }


    // BACKUP AND RECOVER

    const current = edge;

    const backed = Math.max(
        0,
        distance - 18
    );

    mode = "BACKOUT";

    move(

        current,

        distance,

        backed,

        "ST_BACKUP",

        "Front bumper: dead end",

        "Both motors reverse briefly to clear the obstruction. Next, the robot pivots 180 degrees.",

        () => {

            const reverse = opposite(current);

            const d = reverse.length - backed;

            pivot(

                pointAt(reverse, d).angle,

                () => track(reverse, d),

                "180° recovery pivot",

                "The robot turns around and follows the tape back to its most recent junction."

            );

        }

    );

}


/* =========================
   REAR BUMPER
========================= */

function rearTap(internal = false) {

    if (!internal && $("rear").disabled) {
        return;
    }

    rearUntil = clock + 550;

    if (mode === "BACKOUT") {

        log(
            "Rear bumper ignored during MODE_BACKOUT."
        );

        return;

    }

    if (mode === "RETURN") {

        halt(

            "Operator stop",

            "A second rear bumper tap in return mode stops both motors."

        );

        return;

    }

    if (!edge) {

        error("No active tape segment.");

        return;

    }

    const reverse = opposite(edge);

    const d = reverse.length - distance;

    mode = "RETURN";

    pivot(

        pointAt(reverse, d).angle,

        () => track(reverse, d),

        "Rear bumper: return mode",

        "Destination input registered. Pivot 180 degrees and navigate back using the stored junction headings."

    );

}


/* =========================
   BUTTON CONTROLS
========================= */

$("auto").addEventListener("click", () => {

    reset();

    start(true);

});

$("front").addEventListener(
    "click",
    () => frontTap()
);

$("rear").addEventListener(
    "click",
    () => rearTap()
);

$("reset").addEventListener(
    "click",
    reset
);

$("pause").addEventListener("click", () => {

    playing = !playing;

    updateUI();

});


/* =========================
   CLICKABLE ROBOT BUMPERS
========================= */

function hitBumper(event) {

    const rect = canvas.getBoundingClientRect();

    const x =
        (event.clientX - rect.left) *
        W / rect.width -
        robot.x;

    const y =
        (event.clientY - rect.top) *
        H / rect.height -
        robot.y;

    const localX =
        x * Math.cos(robot.angle) +
        y * Math.sin(robot.angle);

    const localY =
        -x * Math.sin(robot.angle) +
        y * Math.cos(robot.angle);

    if (
        Math.abs(localY) > 17 ||
        Math.abs(localX) > 30
    ) {
        return null;
    }

    if (
        localX > 12 &&
        !$("front").disabled
    ) {
        return "front";
    }

    if (
        localX < -12 &&
        !$("rear").disabled
    ) {
        return "rear";
    }

    return null;

}

canvas.addEventListener("pointermove", event => {

    canvas.style.cursor =
        hitBumper(event) ? "pointer" : "";

});

canvas.addEventListener("click", event => {

    const hit = hitBumper(event);

    if (hit === "front") {

        frontTap();

    } else if (hit === "rear") {

        rearTap();

    }

});


/* =========================
   ILLUSTRATION COLOURS
========================= */

const colors = {
    paper: "#f8f7f4",
    grid: "#efe1e4",
    ink: "#74354f",
    rose: "#e18498",
    pink: "#b74c70",
    line: "#e8bfcb",
    blush: "#ffd7db",
    muted: "#8a5369"
};


/* =========================
   DRAWING FUNCTIONS
========================= */

function polyline(points, color, width, dash = []) {

    ctx.beginPath();

    ctx.moveTo(...points[0]);

    for (const p of points.slice(1)) {

        ctx.lineTo(...p);

    }

    ctx.lineWidth = width;
    ctx.strokeStyle = color;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.setLineDash(dash);

    ctx.stroke();

    ctx.setLineDash([]);

}

function rect(x, y, w, h, r, fill, stroke) {

    ctx.beginPath();

    ctx.roundRect(
        x,
        y,
        w,
        h,
        r
    );

    ctx.fillStyle = fill;

    ctx.fill();

    if (stroke) {

        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.3;

        ctx.stroke();

    }

}

function text(
    x,
    y,
    value,
    size = 12,
    color = colors.muted,
    align = "left"
) {

    ctx.fillStyle = color;

    ctx.font =
        size + 'px "DM Mono", monospace';

    ctx.textAlign = align;
    ctx.textBaseline = "middle";

    ctx.fillText(value, x, y);

}


/* =========================
   DRAW MAZE
========================= */

function draw() {

    const sx = canvas.width / W;
    const sy = canvas.height / H;

    ctx.setTransform(
        sx, 0,
        0, sy,
        0, 0
    );

    ctx.clearRect(
        0, 0,
        W, H
    );

    ctx.fillStyle = colors.paper;

    ctx.fillRect(
        0, 0,
        W, H
    );


    // BACKGROUND GRID

    ctx.strokeStyle = colors.grid;

    ctx.lineWidth = 0.6;

    for (let x = 25; x < W; x += 25) {

        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();

    }

    for (let y = 25; y < H; y += 25) {

        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();

    }


    // TAPE PATH

    for (const e of edges) {

        polyline(
            e.points,
            colors.ink,
            5
        );

    }


    // EXPLORED AND RETURNED PATHS

    for (const e of edges) {

        if (visited.has(e.key)) {

            polyline(
                e.points,
                colors.rose,
                3
            );

        }

        if (returned.has(e.key)) {

            polyline(
                e.points,
                colors.pink,
                4,
                [8, 5]
            );

        }

    }


    // CURRENT SEGMENT

    if (
        edge &&
        distance > 0 &&
        state !== "ST_WAIT_PRESS"
    ) {

        const part = [edge.points[0]];

        for (
            let i = 1;
            i < edge.points.length &&
            edge.lengths[i] < distance;
            i++
        ) {

            part.push(edge.points[i]);

        }

        const p = pointAt(edge, distance);

        part.push([p.x, p.y]);

        polyline(

            part,

            mode === "RETURN"
                ? colors.pink
                : colors.rose,

            4,

            mode === "RETURN"
                ? [8, 5]
                : []

        );

    }


    // DEAD-END BARRIERS

    for (const n of barriers) {

        const [x, y] = nodes[n];

        const other = graph[n][0];

        const h = other.heading;

        if (h === 0 || h === 2) {

            rect(
                x - 25,
                y - 7,
                50,
                14,
                2,
                "#e7d9dd",
                "#b99aa5"
            );

        } else {

            rect(
                x - 7,
                y - 25,
                14,
                50,
                2,
                "#e7d9dd",
                "#b99aa5"
            );

        }

        if (n === "X1" || n === "X2") {

            text(
                x,
                y - 19,
                "DEAD END",
                10,
                colors.muted,
                "center"
            );

        }

        if (n === "X3") {

            text(
                x,
                y + 20,
                "DEAD END",
                10,
                colors.muted,
                "center"
            );

        }

    }


    // JUNCTION MARKERS

    for (const [i, n] of [...junctions].entries()) {

        const [x, y] = nodes[n];

        ctx.beginPath();

        ctx.arc(
            x,
            y,
            6,
            0,
            Math.PI * 2
        );

        ctx.fillStyle = colors.paper;
        ctx.fill();

        ctx.strokeStyle = colors.pink;
        ctx.lineWidth = 1.5;

        ctx.stroke();

        text(
            x + 12,
            y + 17,
            "J" + (i + 1),
            10
        );

    }


    // START LABEL

    rect(
        37, 421,
        66, 29,
        3,
        colors.paper,
        colors.pink
    );

    text(
        70,
        436,
        "START",
        12,
        colors.ink,
        "center"
    );


    // FINISH LABEL

    rect(
        44, 65,
        96, 29,
        3,
        colors.blush,
        colors.pink
    );

    text(
        92,
        80,
        "FINISH",
        12,
        colors.ink,
        "center"
    );

    text(
        26,
        26,
        "TAPE COURSE",
        11,
        colors.muted
    );


    /* =========================
       DRAW EEBOT
    ========================= */

    ctx.save();

    ctx.translate(robot.x, robot.y);

    ctx.rotate(robot.angle);


    // ROBOT BODY

    ctx.shadowColor = "rgba(116,53,79,.17)";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 4;

    rect(
        -19, -12,
        38, 24,
        5,
        colors.blush,
        colors.ink
    );

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;


    // WHEELS

    rect(
        -11, -17,
        19, 6,
        2,
        colors.ink
    );

    rect(
        -11, 11,
        19, 6,
        2,
        colors.ink
    );


    // CIRCUIT BOARD

    rect(
        -11, -8,
        15, 16,
        2,
        colors.ink
    );

    rect(
        -8, -5,
        9, 10,
        1,
        colors.paper
    );

    rect(
        7, -7,
        9, 14,
        2,
        colors.rose
    );


    // FRONT BUMPER

    rect(
        18, -10,
        5, 20,
        2,

        clock < frontUntil
            ? colors.pink
            : colors.paper,

        colors.ink
    );


    // REAR BUMPER

    rect(
        -23, -10,
        5, 20,
        2,

        clock < rearUntil
            ? colors.pink
            : colors.paper,

        colors.ink
    );


    // HEADING INDICATOR

    ctx.beginPath();

    ctx.moveTo(10, -3);
    ctx.lineTo(15, 0);
    ctx.lineTo(10, 3);

    ctx.strokeStyle = colors.ink;

    ctx.lineWidth = 1.5;

    ctx.stroke();

    ctx.restore();

}


/* =========================
   RESPONSIVE CANVAS
========================= */

function resizeCanvas() {

    const dpr = Math.min(
        window.devicePixelRatio || 1,
        2
    );

    const width = Math.max(
        1,
        Math.round(canvas.clientWidth * dpr)
    );

    canvas.width = width;

    canvas.height = Math.round(
        width * H / W
    );

    draw();

}

window.addEventListener(
    "resize",
    resizeCanvas
);


/* =========================
   SMOOTH ANIMATION LOOP
========================= */

function frame(now) {

    const dt = Math.min(
        50,
        Math.max(0, now - lastFrame)
    );

    lastFrame = now;

    clock += dt;

    if (playing) {

        const speed = Number(
            $("speed").value
        ) || 1;

        if (motion) {

            const current = motion;

            current.elapsed += dt * speed;

            current.realElapsed += dt;

            const movementProgress = clamp(

                current.elapsed /
                current.duration,

                0,
                1

            );

            const pacingProgress = current.minDuration

                ? clamp(

                    current.realElapsed /
                    current.minDuration,

                    0,
                    1

                )

                : 1;


            // Stretch the actual movement rather than
            // pausing after every completed movement.

            const t = Math.min(

                movementProgress,

                pacingProgress

            );

            current.update(t);

            if (t === 1) {

                motion = null;

                current.done();

                updateUI();

            }

        }

    }


    // BUMPER INDICATORS

    $("front-light").classList.toggle(
        "on",
        clock < frontUntil
    );

    $("rear-light").classList.toggle(
        "on",
        clock < rearUntil
    );

    $("heading").textContent = labels[heading];

    draw();

    requestAnimationFrame(frame);

}


/* =========================
   INITIALIZE DEMONSTRATION
========================= */

reset();

resizeCanvas();

requestAnimationFrame(frame);