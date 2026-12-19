-- Manual card-to-card payments: learners can attach an optional tracking code
-- to the payment record, and bookings awaiting payment confirmation reserve
-- the tutor's time just like every other active booking status.

ALTER TABLE "Payment" ADD COLUMN "trackingCode" TEXT;

ALTER TABLE "Booking" DROP CONSTRAINT "Booking_tutor_time_no_overlap";

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tutor_time_no_overlap"
  EXCLUDE USING gist (
    "tutorId" WITH =,
    tstzrange("startTime", "endTime", '[)') WITH &&
  )
  WHERE (
    upper(status) IN (
      'ACCEPTED', 'CONFIRMED', 'PAYMENT_PENDING', 'PAYMENT_SUBMITTED', 'PAID',
      'COMPLETED', 'DISPUTED'
    )
  );
