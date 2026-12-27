const TOURISM_DATA = (() => {

  const schema = {};
  const tables = {};

  function add(name, columns, keys, references, rows) {

    schema[name] = {

      columns: columns.map(([name, type]) => ({
        name,
        type
      })),

      keys,

      references: references.map(([column, table, target]) => ({
        column,
        table,
        target
      }))

    };

    tables[name] = rows.map(row =>

      Object.fromEntries(
        columns.map(([name], i) => [name, row[i]])
      )

    );

  }


  // ==========================================
  // PERSON TABLE
  // ==========================================

  add(

    "person",

    [
      ["PersonID", "NUMBER(8)"],
      ["FirstName", "VARCHAR2(30)"],
      ["LastName", "VARCHAR2(30)"],
      ["Email", "VARCHAR2(60)"],
      ["Phone", "VARCHAR2(15)"]
    ],

    ["PersonID"],

    [],

    [
      [1001, "Demo", "Customer1", "person01@example.test", null],
      [1002, "Demo", "Customer2", "person02@example.test", null],
      [1003, "Demo", "Customer3", "person03@example.test", null],
      [1004, "Demo", "Customer4", "person04@example.test", null],
      [1005, "Demo", "Customer5", "person05@example.test", null],
      [1006, "Demo", "Customer6", "person06@example.test", null],
      [1007, "Demo", "Customer7", "person07@example.test", null],
      [1008, "Demo", "Customer8", "person08@example.test", null],
      [1009, "Demo", "Customer9", "person09@example.test", null],
      [1010, "Demo", "Customer10", "person10@example.test", null],
      [1011, "Demo", "Guide11", "person11@example.test", null],
      [1012, "Demo", "Guide12", "person12@example.test", null],
      [1013, "Demo", "Guide13", "person13@example.test", null],
      [1014, "Demo", "Guide14", "person14@example.test", null],
      [1015, "Demo", "Guide15", "person15@example.test", null],
      [1016, "Demo", "Guide16", "person16@example.test", null]
    ]

  );


  // ==========================================
  // CUSTOMER TABLE
  // ==========================================

  add(

    "customer",

    [
      ["PersonID", "NUMBER(8)"],
      ["LoyaltyTier", "VARCHAR2(20)"]
    ],

    ["PersonID"],

    [
      ["PersonID", "person", "PersonID"]
    ],

    [
      [1001, "Gold"],
      [1002, "Silver"],
      [1003, "Bronze"],
      [1004, "Gold"],
      [1005, "Silver"],
      [1006, null],
      [1007, "Bronze"],
      [1008, "Gold"],
      [1009, null],
      [1010, "Silver"]
    ]

  );


  // ==========================================
  // TOUR GUIDE TABLE
  // ==========================================

  add(

    "tour_guide",

    [
      ["PersonID", "NUMBER(8)"]
    ],

    ["PersonID"],

    [
      ["PersonID", "person", "PersonID"]
    ],

    [
      [1011],
      [1012],
      [1013],
      [1014],
      [1015],
      [1016]
    ]

  );


  // ==========================================
  // TOUR GUIDE LANGUAGE TABLE
  // ==========================================

  add(

    "tour_guide_language",

    [
      ["PersonID", "NUMBER(8)"],
      ["Language", "VARCHAR2(40)"]
    ],

    ["PersonID", "Language"],

    [
      ["PersonID", "tour_guide", "PersonID"]
    ],

    [
      [1011, "English"],
      [1011, "French"],
      [1012, "English"],
      [1012, "Japanese"],
      [1013, "Arabic"],
      [1013, "English"],
      [1013, "French"],
      [1014, "English"],
      [1014, "Italian"],
      [1015, "English"],
      [1015, "German"],
      [1015, "Russian"],
      [1016, "English"],
      [1016, "Portuguese"],
      [1016, "Spanish"]
    ]

  );


  // ==========================================
  // TOUR TABLE
  // ==========================================

  add(

    "tour",

    [
      ["TourID", "NUMBER(6)"],
      ["TourName", "VARCHAR2(60)"],
      ["Price", "NUMBER(8,2)"],
      ["Description", "VARCHAR2(500)"]
    ],

    ["TourID"],

    [],

    [
      [
        101,
        "Paris and Loire Valley Escape",
        1899.00,
        "Seven days in Paris plus a day trip to the Loire Valley castles."
      ],

      [
        102,
        "Classic Italy",
        2499.00,
        "Rome, Florence and Venice by train over twelve days."
      ],

      [
        103,
        "Japan Cherry Blossom Trail",
        3299.00,
        "Tokyo and Kyoto during cherry blossom season."
      ],

      [
        104,
        "Moroccan Desert Adventure",
        1599.00,
        "Markets of Marrakech, the medina of Fes and a desert camp."
      ],

      [
        105,
        "Iberian Highlights",
        2099.00,
        "Madrid and Lisbon with food tours in both cities."
      ],

      [
        106,
        "Eastern Europe Capitals",
        1799.00,
        "Prague, Vienna and Budapest by rail."
      ],

      [
        107,
        "Weekend in Montreal",
        649.00,
        "A three-day long-weekend trip to Old Montreal."
      ],

      [
        108,
        "Brazil Coast and Rainforest",
        2899.00,
        "Beaches of Rio de Janeiro and the Amazon near Manaus."
      ]
    ]

  );


  // ==========================================
  // DESTINATION TABLE
  // ==========================================

  add(

    "destination",

    [
      ["DestinationID", "NUMBER(6)"],
      ["City", "VARCHAR2(40)"],
      ["Country", "VARCHAR2(40)"]
    ],

    ["DestinationID"],

    [],

    [
      [201, "Paris", "France"],
      [202, "Tours", "France"],
      [203, "Rome", "Italy"],
      [204, "Florence", "Italy"],
      [205, "Venice", "Italy"],
      [206, "Tokyo", "Japan"],
      [207, "Kyoto", "Japan"],
      [208, "Marrakech", "Morocco"],
      [209, "Fes", "Morocco"],
      [210, "Madrid", "Spain"],
      [211, "Lisbon", "Portugal"],
      [212, "Prague", "Czech Republic"],
      [213, "Vienna", "Austria"],
      [214, "Budapest", "Hungary"],
      [215, "Montreal", "Canada"],
      [216, "Rio de Janeiro", "Brazil"],
      [217, "Manaus", "Brazil"]
    ]

  );


  // ==========================================
  // DESTINATION LANDMARK TABLE
  // ==========================================

  add(

    "destination_landmark",

    [
      ["DestinationID", "NUMBER(6)"],
      ["Landmark", "VARCHAR2(80)"]
    ],

    ["DestinationID", "Landmark"],

    [
      ["DestinationID", "destination", "DestinationID"]
    ],

    [
      [201, "Eiffel Tower"],
      [201, "Louvre Museum"],
      [202, "Chateau de Chenonceau"],
      [203, "Colosseum"],
      [203, "Vatican Museums"],
      [204, "Uffizi Gallery"],
      [205, "Grand Canal"],
      [205, "Rialto Bridge"],
      [206, "Senso-ji Temple"],
      [206, "Shibuya Crossing"],
      [207, "Fushimi Inari Shrine"],
      [208, "Jemaa el-Fnaa"],
      [209, "Fes el-Bali Medina"],
      [210, "Prado Museum"],
      [211, "Belem Tower"],
      [212, "Charles Bridge"],
      [213, "Schonbrunn Palace"],
      [214, "Buda Castle"],
      [215, "Old Port"],
      [215, "Notre-Dame Basilica"],
      [216, "Christ the Redeemer"],
      [217, "Amazon Theatre"]
    ]

  );


  // ==========================================
  // GUIDE TOUR TABLE
  // ==========================================

  add(

    "guide_tour",

    [
      ["GuidePersonID", "NUMBER(8)"],
      ["TourID", "NUMBER(6)"]
    ],

    ["GuidePersonID", "TourID"],

    [
      ["GuidePersonID", "tour_guide", "PersonID"],
      ["TourID", "tour", "TourID"]
    ],

    [
      [1011, 101],
      [1011, 107],
      [1012, 103],
      [1013, 101],
      [1013, 104],
      [1014, 102],
      [1015, 106],
      [1016, 105],
      [1016, 108]
    ]

  );


  // ==========================================
  // TOUR VISITS TABLE
  // ==========================================

  add(

    "tour_visits",

    [
      ["TourID", "NUMBER(6)"],
      ["DestinationID", "NUMBER(6)"]
    ],

    ["TourID", "DestinationID"],

    [
      ["TourID", "tour", "TourID"],
      ["DestinationID", "destination", "DestinationID"]
    ],

    [
      [101, 201],
      [101, 202],
      [102, 203],
      [102, 204],
      [102, 205],
      [103, 206],
      [103, 207],
      [104, 208],
      [104, 209],
      [105, 210],
      [105, 211],
      [106, 212],
      [106, 213],
      [106, 214],
      [107, 215],
      [108, 216],
      [108, 217]
    ]

  );


  // ==========================================
  // DEPARTURE TABLE
  // ==========================================

  add(

    "departure",

    [
      ["DepartureID", "NUMBER(8)"],
      ["TourID", "NUMBER(6)"],
      ["StartDate", "DATE"],
      ["EndDate", "DATE"],
      ["Capacity", "NUMBER(4)"]
    ],

    ["DepartureID"],

    [
      ["TourID", "tour", "TourID"]
    ],

    [
      [301, 101, "2026-05-10", "2026-05-17", 20],
      [302, 101, "2026-09-06", "2026-09-13", 20],
      [303, 102, "2026-06-01", "2026-06-12", 25],
      [304, 102, "2026-10-15", "2026-10-26", 25],
      [305, 103, "2026-03-28", "2026-04-08", 15],
      [306, 103, "2027-03-27", "2027-04-07", 15],
      [307, 104, "2026-11-05", "2026-11-14", 12],
      [308, 105, "2026-07-12", "2026-07-22", 18],
      [309, 106, "2026-08-03", "2026-08-13", 22],
      [310, 107, "2026-10-23", "2026-10-25", 30],
      [311, 107, "2026-12-04", "2026-12-06", 30],
      [312, 108, "2027-01-15", "2027-01-28", 16]
    ]

  );


  // ==========================================
  // BOOKING TABLE
  // ==========================================

  add(

    "booking",

    [
      ["BookingID", "NUMBER(10)"],
      ["CustomerPersonID", "NUMBER(8)"],
      ["DepartureID", "NUMBER(8)"],
      ["BookingDate", "DATE"],
      ["NumTravellers", "NUMBER(3)"],
      ["Status", "VARCHAR2(10)"]
    ],

    ["BookingID"],

    [
      ["CustomerPersonID", "customer", "PersonID"],
      ["DepartureID", "departure", "DepartureID"]
    ],

    [
      [5001, 1001, 301, "2026-02-10", 2, "Confirmed"],
      [5002, 1002, 301, "2026-02-14", 1, "Confirmed"],
      [5003, 1003, 303, "2026-03-01", 4, "Confirmed"],
      [5004, 1004, 305, "2026-01-05", 2, "Confirmed"],
      [5005, 1005, 308, "2026-04-20", 3, "Confirmed"],
      [5006, 1006, 309, "2026-05-02", 2, "Cancelled"],
      [5007, 1007, 310, "2026-08-15", 2, "Confirmed"],
      [5008, 1008, 304, "2026-07-01", 2, "Confirmed"],
      [5009, 1001, 307, "2026-08-30", 2, "Pending"],
      [5010, 1009, 302, "2026-06-11", 1, "Confirmed"],
      [5011, 1010, 312, "2026-09-20", 5, "Pending"],
      [5012, 1002, 306, "2026-09-25", 2, "Pending"],
      [5013, 1003, 311, "2026-09-28", 3, "Pending"],
      [5014, 1004, 309, "2026-05-15", 2, "Confirmed"],
      [5015, 1005, 310, "2026-09-01", 4, "Confirmed"],
      [5016, 1008, 303, "2026-03-10", 1, "Cancelled"],
      [5017, 1007, 304, "2026-07-20", 2, "Confirmed"],
      [5018, 1010, 308, "2026-05-05", 2, "Confirmed"]
    ]

  );


  // ==========================================
  // PAYMENT TABLE
  // ==========================================

  add(

    "payment",

    [
      ["PaymentID", "NUMBER(10)"],
      ["BookingID", "NUMBER(10)"],
      ["Amount", "NUMBER(10,2)"],
      ["Method", "VARCHAR2(15)"],
      ["PaymentDate", "DATE"]
    ],

    ["PaymentID"],

    [
      ["BookingID", "booking", "BookingID"]
    ],

    [
      [7001, 5001, 3798.00, "Card", "2026-02-10"],
      [7002, 5002, 1899.00, "Bank Transfer", "2026-02-15"],
      [7003, 5003, 9996.00, "Card", "2026-03-01"],
      [7004, 5004, 6598.00, "Card", "2026-01-05"],
      [7005, 5005, 6297.00, "Bank Transfer", "2026-04-22"],
      [7006, 5007, 1298.00, "Cash", "2026-08-15"],
      [7007, 5008, 2499.00, "Card", "2026-07-01"],
      [7008, 5008, 2499.00, "Card", "2026-09-15"],
      [7009, 5009, 500.00, "Cash", "2026-08-30"],
      [7010, 5010, 1899.00, "Card", "2026-06-11"],
      [7011, 5014, 3598.00, "Bank Transfer", "2026-05-16"],
      [7012, 5015, 2596.00, "Card", "2026-09-01"],
      [7013, 5017, 4998.00, "Bank Transfer", "2026-07-21"],
      [7014, 5018, 4198.00, "Cash", "2026-05-05"],
      [7015, 5011, 1000.00, "Card", "2026-09-20"]
    ]

  );


  // ==========================================
  // CARD PAYMENT TABLE
  // ==========================================

  add(

    "card_payment",

    [
      ["PaymentID", "NUMBER(10)"],
      ["CardType", "VARCHAR2(30)"],
      ["LastFour", "CHAR(4)"]
    ],

    ["PaymentID"],

    [
      ["PaymentID", "payment", "PaymentID"]
    ],

    [
      [7001, "Visa", "1001"],
      [7003, "Mastercard", "1003"],
      [7004, "Visa", "1004"],
      [7007, "Amex", "1007"],
      [7008, "Amex", "1008"],
      [7010, "Visa", "1010"],
      [7012, "Mastercard", "1012"],
      [7015, "Visa", "1015"]
    ]

  );


  // ==========================================
  // BANK TRANSFER TABLE
  // ==========================================

  add(

    "bank_transfer",

    [
      ["PaymentID", "NUMBER(10)"],
      ["BankRef", "VARCHAR2(60)"]
    ],

    ["PaymentID"],

    [
      ["PaymentID", "payment", "PaymentID"]
    ],

    [
      [7002, "DEMO-REF-7002"],
      [7005, "DEMO-REF-7005"],
      [7011, "DEMO-REF-7011"],
      [7013, "DEMO-REF-7013"]
    ]

  );


  // ==========================================
  // CASH PAYMENT TABLE
  // ==========================================

  add(

    "cash_payment",

    [
      ["PaymentID", "NUMBER(10)"],
      ["ReceivedBy", "VARCHAR2(60)"]
    ],

    ["PaymentID"],

    [
      ["PaymentID", "payment", "PaymentID"]
    ],

    [
      [7006, "Demo Staff"],
      [7009, "Demo Staff"],
      [7014, "Demo Staff"]
    ]

  );


  // ==========================================
  // ORIGINAL SQL REPORTS
  // ==========================================

  const queries = [

    {

      title: "Tours and destinations",

      description:
        "Join tours, tour_visits and destinations to list each location on every tour.",

      technique: "JOIN · ORDER BY",

      sql: `SELECT
    t.TourName AS "Tour Name",
    d.City AS "City",
    d.Country AS "Country"
FROM tour t
JOIN tour_visits tv
    ON t.TourID = tv.TourID
JOIN destination d
    ON tv.DestinationID = d.DestinationID
ORDER BY t.TourName, d.Country, d.City;`

    },


    {

      title: "Tours with more than 4 travellers",

      description:
        "Aggregate traveller counts, exclude cancelled bookings and filter groups using HAVING.",

      technique: "GROUP BY · HAVING",

      sql: `SELECT
    t.TourName AS "Tour Name",
    SUM(b.NumTravellers) AS "Total Travellers"
FROM tour t
JOIN departure d
    ON t.TourID = d.TourID
JOIN booking b
    ON d.DepartureID = b.DepartureID
WHERE b.Status <> 'Cancelled'
GROUP BY t.TourName
HAVING SUM(b.NumTravellers) > 4
ORDER BY SUM(b.NumTravellers) DESC;`

    },


    {

      title: "Payment details by method",

      description:
        "Combine the three normalized payment subtype tables using UNION ALL.",

      technique: "UNION ALL · JOIN",

      sql: `SELECT
    p.PaymentID AS "Payment ID",
    p.Method AS "Method",
    TO_CHAR(p.Amount, 'FM$999,990.00') AS "Amount",
    cp.CardType || ' ending in ' || cp.LastFour AS "Details"
FROM payment p
JOIN card_payment cp
    ON p.PaymentID = cp.PaymentID
UNION ALL
SELECT
    p.PaymentID,
    p.Method,
    TO_CHAR(p.Amount, 'FM$999,990.00'),
    bt.BankRef
FROM payment p
JOIN bank_transfer bt
    ON p.PaymentID = bt.PaymentID
UNION ALL
SELECT
    p.PaymentID,
    p.Method,
    TO_CHAR(p.Amount, 'FM$999,990.00'),
    'Received by ' || cash.ReceivedBy
FROM payment p
JOIN cash_payment cash
    ON p.PaymentID = cash.PaymentID
ORDER BY 1;`

    },


    {

      title: "Payments above average",

      description:
        "Use a scalar subquery to compare each payment against the average amount.",

      technique: "Subquery · AVG",

      sql: `SELECT
    p.PaymentID AS "Payment ID",
    p.Method AS "Method",
    TO_CHAR(p.Amount, 'FM$999,990.00') AS "Amount"
FROM payment p
WHERE p.Amount > (
    SELECT AVG(Amount)
    FROM payment
)
ORDER BY p.Amount DESC;`

    },


    {

      title: "Tour price and guide summary",

      description:
        "Join tours and guide assignments, then count guides per tour.",

      technique: "GROUP BY · COUNT",

      sql: `SELECT
    t.TourName AS "Tour Name",
    TO_CHAR(t.Price, 'FM$999,990.00') AS "Price",
    COUNT(gt.GuidePersonID) AS "Guides Available"
FROM tour t
JOIN guide_tour gt
    ON t.TourID = gt.TourID
GROUP BY t.TourName, t.Price
ORDER BY t.Price DESC;`

    }

  ];


  return {
    tables,
    schema,
    queries
  };

})();