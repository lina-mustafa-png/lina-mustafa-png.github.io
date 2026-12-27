SET LINESIZE 150
SET PAGESIZE 50

PROMPT =============================================
PROMPT      TOUR PRICE AND GUIDE SUMMARY
PROMPT =============================================

SELECT
    t.TourName AS "Tour Name",
    TO_CHAR(t.Price, 'FM$999,990.00') AS "Price",
    COUNT(gt.GuidePersonID) AS "Guides Available"
FROM tour t
JOIN guide_tour gt
    ON t.TourID = gt.TourID
GROUP BY t.TourName, t.Price
ORDER BY t.Price DESC;

EXIT;
