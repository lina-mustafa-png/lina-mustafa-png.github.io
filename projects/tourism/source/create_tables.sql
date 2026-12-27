SET LINESIZE 200
SET PAGESIZE 100

DROP TABLE card_payment         CASCADE CONSTRAINTS;
DROP TABLE bank_transfer        CASCADE CONSTRAINTS;
DROP TABLE cash_payment         CASCADE CONSTRAINTS;
DROP TABLE payment              CASCADE CONSTRAINTS;
DROP TABLE booking              CASCADE CONSTRAINTS;
DROP TABLE departure            CASCADE CONSTRAINTS;
DROP TABLE guide_tour           CASCADE CONSTRAINTS;
DROP TABLE tour_visits          CASCADE CONSTRAINTS;
DROP TABLE tour_guide_language  CASCADE CONSTRAINTS;
DROP TABLE tour_guide           CASCADE CONSTRAINTS;
DROP TABLE destination_landmark CASCADE CONSTRAINTS;
DROP TABLE destination          CASCADE CONSTRAINTS;
DROP TABLE tour                 CASCADE CONSTRAINTS;
DROP TABLE customer             CASCADE CONSTRAINTS;
DROP TABLE person               CASCADE CONSTRAINTS;

CREATE TABLE person (
    PersonID  NUMBER(8)     CONSTRAINT person_pk PRIMARY KEY,
    FirstName VARCHAR2(30)  NOT NULL,
    LastName  VARCHAR2(30)  NOT NULL,
    Email     VARCHAR2(60)  NOT NULL,
    Phone     VARCHAR2(15),
    CONSTRAINT person_email_uq UNIQUE (Email),
    CONSTRAINT person_email_ck CHECK (Email LIKE '%_@_%._%')
);

CREATE TABLE customer (
    PersonID    NUMBER(8) CONSTRAINT customer_pk PRIMARY KEY,
    LoyaltyTier VARCHAR2(20),
    CONSTRAINT customer_person_fk FOREIGN KEY (PersonID)
        REFERENCES person(PersonID)
);

CREATE TABLE tour_guide (
    PersonID NUMBER(8) CONSTRAINT tour_guide_pk PRIMARY KEY,
    CONSTRAINT guide_person_fk FOREIGN KEY (PersonID)
        REFERENCES person(PersonID)
);

CREATE TABLE tour_guide_language (
    PersonID NUMBER(8)    NOT NULL,
    Language VARCHAR2(40) NOT NULL,
    CONSTRAINT guide_language_pk PRIMARY KEY (PersonID, Language),
    CONSTRAINT gl_guide_fk FOREIGN KEY (PersonID)
        REFERENCES tour_guide(PersonID) ON DELETE CASCADE
);

CREATE TABLE tour (
    TourID      NUMBER(6)     CONSTRAINT tour_pk PRIMARY KEY,
    TourName    VARCHAR2(60)  NOT NULL,
    Price       NUMBER(8,2)   NOT NULL,
    Description VARCHAR2(500),
    CONSTRAINT tour_price_ck CHECK (Price >= 0)
);

CREATE TABLE destination (
    DestinationID NUMBER(6)    CONSTRAINT destination_pk PRIMARY KEY,
    City          VARCHAR2(40) NOT NULL,
    Country       VARCHAR2(40) NOT NULL,
    CONSTRAINT destination_city_uq UNIQUE (City, Country)
);

CREATE TABLE destination_landmark (
    DestinationID NUMBER(6)    NOT NULL,
    Landmark      VARCHAR2(80) NOT NULL,
    CONSTRAINT destination_landmark_pk PRIMARY KEY (DestinationID, Landmark),
    CONSTRAINT dl_destination_fk FOREIGN KEY (DestinationID)
        REFERENCES destination(DestinationID) ON DELETE CASCADE
);

CREATE TABLE guide_tour (
    GuidePersonID NUMBER(8) NOT NULL,
    TourID        NUMBER(6) NOT NULL,
    CONSTRAINT guide_tour_pk PRIMARY KEY (GuidePersonID, TourID),
    CONSTRAINT gt_guide_fk FOREIGN KEY (GuidePersonID)
        REFERENCES tour_guide(PersonID) ON DELETE CASCADE,
    CONSTRAINT gt_tour_fk FOREIGN KEY (TourID)
        REFERENCES tour(TourID) ON DELETE CASCADE
);

CREATE TABLE tour_visits (
    TourID        NUMBER(6) NOT NULL,
    DestinationID NUMBER(6) NOT NULL,
    CONSTRAINT tour_visits_pk PRIMARY KEY (TourID, DestinationID),
    CONSTRAINT tv_tour_fk FOREIGN KEY (TourID)
        REFERENCES tour(TourID) ON DELETE CASCADE,
    CONSTRAINT tv_destination_fk FOREIGN KEY (DestinationID)
        REFERENCES destination(DestinationID) ON DELETE CASCADE
);

CREATE TABLE departure (
    DepartureID NUMBER(8) CONSTRAINT departure_pk PRIMARY KEY,
    TourID      NUMBER(6) NOT NULL,
    StartDate   DATE      NOT NULL,
    EndDate     DATE      NOT NULL,
    Capacity    NUMBER(4) NOT NULL,
    CONSTRAINT departure_tour_fk FOREIGN KEY (TourID)
        REFERENCES tour(TourID),
    CONSTRAINT departure_dates_ck CHECK (EndDate >= StartDate),
    CONSTRAINT departure_capacity_ck CHECK (Capacity > 0)
);

CREATE TABLE booking (
    BookingID        NUMBER(10)   CONSTRAINT booking_pk PRIMARY KEY,
    CustomerPersonID NUMBER(8)    NOT NULL,
    DepartureID      NUMBER(8)    NOT NULL,
    BookingDate      DATE         DEFAULT SYSDATE NOT NULL,
    NumTravellers    NUMBER(3)    DEFAULT 1 NOT NULL,
    Status           VARCHAR2(10) DEFAULT 'Pending' NOT NULL,
    CONSTRAINT booking_customer_fk FOREIGN KEY (CustomerPersonID)
        REFERENCES customer(PersonID),
    CONSTRAINT booking_departure_fk FOREIGN KEY (DepartureID)
        REFERENCES departure(DepartureID),
    CONSTRAINT booking_travellers_ck CHECK (NumTravellers > 0),
    CONSTRAINT booking_status_ck
        CHECK (Status IN ('Pending', 'Confirmed', 'Cancelled'))
);

CREATE TABLE payment (
    PaymentID   NUMBER(10)   CONSTRAINT payment_pk PRIMARY KEY,
    BookingID   NUMBER(10)   NOT NULL,
    Amount      NUMBER(10,2) NOT NULL,
    Method      VARCHAR2(15) NOT NULL,
    PaymentDate DATE         DEFAULT SYSDATE NOT NULL,
    CONSTRAINT payment_booking_fk FOREIGN KEY (BookingID)
        REFERENCES booking(BookingID),
    CONSTRAINT payment_amount_ck CHECK (Amount > 0),
    CONSTRAINT payment_method_ck
        CHECK (Method IN ('Card', 'Bank Transfer', 'Cash')),
    CONSTRAINT payment_id_method_uq UNIQUE (PaymentID, Method)
);


CREATE TABLE card_payment (
    PaymentID NUMBER(10) CONSTRAINT card_payment_pk PRIMARY KEY,
    CardType VARCHAR2(30) NOT NULL,
    LastFour CHAR(4) NOT NULL,
    CONSTRAINT card_last_four_ck CHECK (REGEXP_LIKE(LastFour, '^[0-9]{4}$')),
    CONSTRAINT card_parent_fk FOREIGN KEY (PaymentID)
        REFERENCES payment(PaymentID)
);


CREATE TABLE bank_transfer (
    PaymentID NUMBER(10) CONSTRAINT bank_transfer_pk PRIMARY KEY,
    BankRef VARCHAR2(60) NOT NULL,
    CONSTRAINT bank_parent_fk FOREIGN KEY (PaymentID)
        REFERENCES payment(PaymentID)
);



CREATE TABLE cash_payment (
    PaymentID NUMBER(10) CONSTRAINT cash_payment_pk PRIMARY KEY,
    ReceivedBy VARCHAR2(60) NOT NULL,
    CONSTRAINT cash_parent_fk FOREIGN KEY (PaymentID)
        REFERENCES payment(PaymentID)
);


CREATE OR REPLACE VIEW customer_booking_view AS
SELECT
    b.BookingID,
    p.PersonID AS CustomerID,
    p.FirstName,
    p.LastName,
    t.TourID,
    t.TourName,
    d.DepartureID,
    d.StartDate,
    d.EndDate,
    b.BookingDate,
    b.NumTravellers,
    b.Status
FROM person p
JOIN customer c
    ON p.PersonID = c.PersonID
JOIN booking b
    ON c.PersonID = b.CustomerPersonID
JOIN departure d
    ON b.DepartureID = d.DepartureID
JOIN tour t
    ON d.TourID = t.TourID;

CREATE OR REPLACE VIEW tour_revenue_view AS
SELECT
    t.TourID,
    t.TourName,
    COUNT(DISTINCT b.BookingID) AS TotalBookings,
    NVL(SUM(p.Amount), 0) AS TotalRevenue
FROM tour t
LEFT JOIN departure d
    ON t.TourID = d.TourID
LEFT JOIN booking b
    ON d.DepartureID = b.DepartureID
LEFT JOIN payment p
    ON b.BookingID = p.BookingID
GROUP BY t.TourID, t.TourName;

-- Create payment subtype validation triggers
@payment_triggers.sql

EXIT
