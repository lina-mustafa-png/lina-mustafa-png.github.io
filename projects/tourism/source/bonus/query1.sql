SET LINESIZE 150
SET PAGESIZE 50

PROMPT =============================================
PROMPT          TOURS AND DESTINATIONS
PROMPT =============================================

SELECT
    t.TourName AS "Tour Name",
    d.City AS "City",
    d.Country AS "Country"
FROM tour t
JOIN tour_visits tv
    ON t.TourID = tv.TourID
JOIN destination d
    ON tv.DestinationID = d.DestinationID
ORDER BY t.TourName, d.Country, d.City;

EXIT;
