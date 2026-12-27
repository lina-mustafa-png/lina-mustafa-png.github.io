SET LINESIZE 150
SET PAGESIZE 50

PROMPT =============================================
PROMPT     TOURS WITH MORE THAN 4 TRAVELLERS
PROMPT =============================================

SELECT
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
ORDER BY SUM(b.NumTravellers) DESC;

EXIT;
