SET LINESIZE 150
SET PAGESIZE 50

PROMPT =============================================
PROMPT        PAYMENTS ABOVE AVERAGE
PROMPT =============================================

SELECT
    p.PaymentID AS "Payment ID",
    p.Method AS "Method",
    TO_CHAR(p.Amount, 'FM$999,990.00') AS "Amount"
FROM payment p
WHERE p.Amount > (
    SELECT AVG(Amount)
    FROM payment
)
ORDER BY p.Amount DESC;

EXIT;
