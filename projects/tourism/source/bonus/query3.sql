SET LINESIZE 150
SET PAGESIZE 50

PROMPT =============================================
PROMPT        PAYMENT DETAILS BY METHOD
PROMPT =============================================

SELECT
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
ORDER BY 1;

EXIT;
