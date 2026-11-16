-- Phase 4 booking-overlap rule that Prisma cannot express: a tutor cannot be
-- booked twice for overlapping accepted times.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tutor_time_no_overlap"
  EXCLUDE USING gist (
    "tutorId" WITH =,
    tstzrange("startTime", "endTime", '[)') WITH &&
  )
  WHERE (
    upper(status) IN (
      'ACCEPTED', 'CONFIRMED', 'PAYMENT_PENDING', 'PAID',
      'COMPLETED', 'DISPUTED'
    )
  );
