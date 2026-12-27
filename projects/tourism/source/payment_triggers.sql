
-- ==========================================
-- Assignment 9: Payment Validation Triggers
-- ==========================================

-- Prevent changes to a payment method when
-- the payment already has subtype details.

CREATE OR REPLACE TRIGGER payment_method_guard
BEFORE UPDATE OF Method ON payment
FOR EACH ROW
DECLARE
    v_count NUMBER;
BEGIN
    IF :OLD.Method <> :NEW.Method THEN
        SELECT
            (SELECT COUNT(*) FROM card_payment
             WHERE PaymentID = :OLD.PaymentID) +
            (SELECT COUNT(*) FROM bank_transfer
             WHERE PaymentID = :OLD.PaymentID) +
            (SELECT COUNT(*) FROM cash_payment
             WHERE PaymentID = :OLD.PaymentID)
        INTO v_count
        FROM dual;

        IF v_count > 0 THEN
            RAISE_APPLICATION_ERROR(
                -20001,
                'Cannot change payment method while subtype details exist.'
            );
        END IF;
    END IF;
END;
/

-- Ensure card details belong to a Card payment.

CREATE OR REPLACE TRIGGER card_payment_type_guard
BEFORE INSERT OR UPDATE OF PaymentID ON card_payment
FOR EACH ROW
DECLARE
    v_method payment.Method%TYPE;
BEGIN
    SELECT Method
    INTO v_method
    FROM payment
    WHERE PaymentID = :NEW.PaymentID
    FOR UPDATE;

    IF v_method <> 'Card' THEN
        RAISE_APPLICATION_ERROR(-20002, 'Payment method must be Card');
    END IF;

EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20003, 'Parent payment does not exist');
END;
/

-- Ensure bank transfers belong to a Bank Transfer payment.

CREATE OR REPLACE TRIGGER bank_transfer_type_guard
BEFORE INSERT OR UPDATE OF PaymentID ON bank_transfer
FOR EACH ROW
DECLARE
    v_method payment.Method%TYPE;
BEGIN
    SELECT Method
    INTO v_method
    FROM payment
    WHERE PaymentID = :NEW.PaymentID
    FOR UPDATE;

    IF v_method <> 'Bank Transfer' THEN
        RAISE_APPLICATION_ERROR(
            -20004,
            'Payment method must be Bank Transfer'
        );
    END IF;

EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20005, 'Parent payment does not exist');
END;
/

-- Ensure cash details belong to a Cash payment.

CREATE OR REPLACE TRIGGER cash_payment_type_guard
BEFORE INSERT OR UPDATE OF PaymentID ON cash_payment
FOR EACH ROW
DECLARE
    v_method payment.Method%TYPE;
BEGIN
    SELECT Method
    INTO v_method
    FROM payment
    WHERE PaymentID = :NEW.PaymentID
    FOR UPDATE;

    IF v_method <> 'Cash' THEN
        RAISE_APPLICATION_ERROR(-20006, 'Payment method must be Cash');
    END IF;

EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20007, 'Parent payment does not exist');
END;

