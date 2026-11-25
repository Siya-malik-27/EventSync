-- Each booking gets one provider order/payment row in M4. Multiple attempts
-- are recorded on that row rather than creating parallel payment rows.
DROP INDEX "Payment_bookingId_idx";

CREATE UNIQUE INDEX "Payment_bookingId_key" ON "Payment"("bookingId");
