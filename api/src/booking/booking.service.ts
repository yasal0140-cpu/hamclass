import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { retrySerializable } from '../prisma/retry-serializable';
import { SettingsService } from '../settings/settings.service';
import AdService from '../ad/ad.service';
import NotificationService from '../notification/notification.service';
import { OutboxService } from '../mail/outbox.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { hasPermission } from '../auth/permissions';
import { calculateClassAmounts } from 'shared';
import {
  BookingActor,
  BookingEvent,
  BookingTransitionError,
  bookingStateFromStatus,
  bookingStatusFromState,
  transitionBooking,
} from './booking.machine';

/**
 * Booking statuses that reserve the tutor's time, matching the DB exclusion
 * constraint `Booking_tutor_time_no_overlap` (ACCEPTED, CONFIRMED,
 * PAYMENT_PENDING, PAYMENT_SUBMITTED, PAID, COMPLETED, DISPUTED in SQL).
 * Availability pre-checks must use exactly this list; a narrower list lets a
 * conflicting booking through the pre-check only to crash on the constraint
 * with a 500.
 */
const TUTOR_BUSY_STATUSES = [
  'accepted',
  'confirmed',
  'payment_pending',
  'payment_submitted',
  'paid',
  'completed',
  'disputed',
] as const;

/** True when a failed write hit the tutor-overlap exclusion constraint. */
function isTutorOverlapError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('Booking_tutor_time_no_overlap') ||
    message.includes('23P01')
  );
}

@Injectable()
export default class BookingService {
  constructor(
    private prisma: PrismaService,
    private adService: AdService,
    private notificationService: NotificationService,
    @Optional() private settings?: SettingsService,
    @Optional() private outbox?: OutboxService,
    @Optional() private analytics?: AnalyticsService,
  ) {}

  async createBooking(
    learnerId: string,
    adId: string,
    startTimeInput: Date | string,
    endTimeInput: Date | string,
    message?: string,
  ) {
    const startTime = new Date(startTimeInput);
    const endTime = new Date(endTimeInput);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException('A valid start and end time are required');
    }
    if (endTime.getTime() <= startTime.getTime()) {
      throw new BadRequestException('End time must be after start time');
    }
    if (startTime < new Date()) {
      throw new BadRequestException('Start time must be in the future');
    }

    // Only published ads can receive new booking requests
    const ad = await this.adService.findById(adId);
    if (!ad || ad.status !== 'published') {
      throw new BadRequestException(
        'Ad not found or not available for booking',
      );
    }

    // Block own-ad requests
    if (ad.userId === learnerId) {
      throw new BadRequestException('You cannot book your own ad');
    }

    // Calculate price (price per hour * hours)
    const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const priceTotal = ad.pricePerHour * Math.ceil(hours);
    const commissionPercent =
      (await this.settings?.getNumber('commission_rate', 12)) ?? 12;
    const { commissionRials: commission, tutorShareRials: tutorShare } =
      calculateClassAmounts(priceTotal, commissionPercent);
    // READ COMMITTED is sufficient here: pending requests do not reserve tutor
    // time and the unique (learnerId, adId) index rejects duplicate races.
    // Serializable only added false-positive SSI aborts under concurrent writes.
    const booking = await retrySerializable(() =>
      this.prisma.$transaction(async (transaction) => {
        const existingBooking = await transaction.booking.findFirst({
          where: { adId, learnerId },
        });
        if (existingBooking) {
          throw new BadRequestException(
            'You already have a booking for this ad',
          );
        }

        const learner = await transaction.user.findUnique({
          where: { id: learnerId },
          select: { id: true, name: true, username: true },
        });
        if (!learner) {
          throw new BadRequestException('Learner not found');
        }

        const created = await transaction.booking.create({
          data: {
            learnerId,
            tutorId: ad.userId,
            adId,
            status: 'pending',
            startTime,
            endTime,
            priceTotal,
            commission,
            tutorShare,
            commissionPolicySnapshot: {
              version: 'mvp-12-percent-v1',
              rateBps: 1200,
              currency: 'IRR',
            },
            learnerSnapshot: learner,
            tutorSnapshot: {
              id: ad.user.id,
              name: ad.user.name,
              username: ad.user.username,
            },
            adSnapshot: {
              id: ad.id,
              courseTitle: ad.courseTitle,
              universityId: ad.universityId,
              deliveryMode: ad.deliveryMode,
              pricePerHour: ad.pricePerHour,
            },
            priceSnapshot: {
              currency: 'IRR',
              amount: priceTotal,
              commission,
              tutorShare,
            },
            message: message || null,
          },
        });
        await this.enqueueBookingMail(
          transaction,
          {
            recipientId: ad.userId,
            template: 'booking-update',
            dedupeKey: `booking-requested:${created.id}:tutor`,
            status: 'pending',
            detail: `${learner.name || learner.username} برای این آگهی درخواست کلاس ثبت کرد.`,
            amountRials: priceTotal,
            actionPath: '/dashboard/requests-received',
          },
          created,
        );
        return created;
      }),
    ).catch((error) => {
      // The unique (learnerId, adId) index is the final arbiter when two
      // requests for the same learner and ad race past the pre-check.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('You already have a booking for this ad');
      }
      throw error;
    });
    this.outbox?.kick();
    await this.analytics?.track('booking_requested', {
      eventKey: `booking-requested:${booking.id}`,
    });
    return booking;
  }

  async getPricePreview(
    adId: string,
    startTimeInput: Date | string,
    endTimeInput: Date | string,
  ) {
    const startTime = new Date(startTimeInput);
    const endTime = new Date(endTimeInput);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException('A valid start and end time are required');
    }
    if (endTime.getTime() <= startTime.getTime()) {
      throw new BadRequestException('End time must be after start time');
    }

    const ad = await this.adService.findById(adId);
    if (!ad || ad.status !== 'published') {
      throw new BadRequestException(
        'Ad not found or not available for booking',
      );
    }

    const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
    const priceTotal = ad.pricePerHour * Math.ceil(hours);
    const commissionPercent =
      (await this.settings?.getNumber('commission_rate', 12)) ?? 12;
    const { commissionRials: commission, tutorShareRials: tutorShare } =
      calculateClassAmounts(priceTotal, commissionPercent);

    return {
      pricePerHour: ad.pricePerHour,
      hours: Math.ceil(hours),
      priceTotal,
      commission,
      tutorShare,
    };
  }

  async confirmBooking(bookingId: string, actorId?: string) {
    const confirmed = await this.prisma
      .$transaction(
        async (transaction) => {
          await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
        `;
          const booking = await transaction.booking.findUnique({
            where: { id: bookingId },
          });
          if (!booking) {
            throw new BadRequestException('Booking not found');
          }
          const actor = this.bookingActor(booking, actorId);
          if (actor !== 'tutor') {
            throw new ForbiddenException(
              'Only the tutor can accept a booking request',
            );
          }
          const transition = this.transitionBooking(
            bookingStateFromStatus(booking.status),
            'accept',
            actor,
          );
          if (transition.idempotent) return booking;

          await transaction.$queryRaw`
          SELECT "id" FROM "User" WHERE "id" = ${booking.tutorId}::uuid FOR UPDATE
        `;
          const conflict = await transaction.booking.findFirst({
            where: {
              id: { not: booking.id },
              tutorId: booking.tutorId,
              status: { in: [...TUTOR_BUSY_STATUSES] },
              startTime: { lt: booking.endTime },
              endTime: { gt: booking.startTime },
            },
          });
          if (conflict) {
            throw new BadRequestException(
              'Tutor already has a booking during this time',
            );
          }

          const changed = await transaction.booking.updateMany({
            where: { id: bookingId, status: 'pending' },
            data: { status: bookingStatusFromState(transition.state) },
          });
          if (changed.count !== 1) {
            throw new BadRequestException('Booking is no longer pending');
          }
          const updated = await transaction.booking.findUnique({
            where: { id: bookingId },
          });
          if (updated) {
            await this.enqueueBookingMail(
              transaction,
              {
                recipientId: updated.learnerId,
                template: 'booking-update',
                dedupeKey: `booking-accepted:${updated.id}:learner`,
                status: 'accepted',
                detail:
                  'مدرس درخواست شما را پذیرفت. برای ادامه، مبلغ کلاس را پرداخت کنید.',
                amountRials: updated.priceTotal,
              },
              updated,
            );
          }
          return updated;
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error) => {
        // Two concurrent accepts can both pass the pre-check above; the DB
        // exclusion constraint is the final arbiter. Surface it as 409.
        if (isTutorOverlapError(error)) {
          throw new ConflictException(
            'Tutor already has a booking during this time',
          );
        }
        throw error;
      });
    this.outbox?.kick();
    await this.analytics?.track('booking_accepted', {
      eventKey: `booking-accepted:${bookingId}`,
    });
    return confirmed;
  }

  async declineBooking(bookingId: string, actorId?: string) {
    const declined = await this.prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
        `;
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) {
          throw new BadRequestException('Booking not found');
        }
        if (booking.tutorId !== actorId) {
          throw new ForbiddenException(
            'Only the tutor can decline a booking request',
          );
        }
        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'decline',
          'tutor',
        );
        if (transition.idempotent) return booking;

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: booking.status },
          data: {
            status: bookingStatusFromState(transition.state),
            counterStartTime: null,
            counterEndTime: null,
            counterPrice: null,
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking state changed unexpectedly');
        }
        const updated = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (updated) {
          await this.enqueueBookingMail(
            transaction,
            {
              recipientId: updated.learnerId,
              template: 'booking-update',
              dedupeKey: `booking-declined:${updated.id}:learner`,
              status: 'declined',
              detail: 'مدرس درخواست کلاس شما را رد کرد.',
              amountRials: updated.priceTotal,
            },
            updated,
          );
        }
        return updated;
      },
      { isolationLevel: 'Serializable' },
    );
    this.outbox?.kick();
    return declined;
  }

  async counterPropose(
    bookingId: string,
    tutorId: string,
    counterStartTime: Date | string,
    counterEndTime: Date | string,
    counterPrice: number,
  ) {
    const proposed = await this.prisma.$transaction(
      async (transaction) => {
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) throw new NotFoundException('Booking not found');

        // Only tutor can counter-propose
        if (booking.tutorId !== tutorId) {
          throw new ForbiddenException('Only the tutor can counter-propose');
        }

        const startTime = new Date(counterStartTime);
        const endTime = new Date(counterEndTime);
        if (
          Number.isNaN(startTime.getTime()) ||
          Number.isNaN(endTime.getTime())
        ) {
          throw new BadRequestException('Invalid counter-propose times');
        }
        if (endTime.getTime() <= startTime.getTime()) {
          throw new BadRequestException('End time must be after start time');
        }
        if (startTime < new Date()) {
          throw new BadRequestException('Start time must be in the future');
        }

        // Check tutor availability for new time
        const conflict = await transaction.booking.findFirst({
          where: {
            id: { not: booking.id },
            tutorId,
            status: { in: [...TUTOR_BUSY_STATUSES] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        });
        if (conflict) {
          throw new BadRequestException(
            'Tutor already has a booking during the proposed time',
          );
        }

        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'counter_propose',
          'tutor',
        );
        if (transition.idempotent) return booking;

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: 'pending' },
          data: {
            status: bookingStatusFromState(transition.state),
            counterStartTime: startTime,
            counterEndTime: endTime,
            counterPrice,
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking is no longer pending');
        }
        const updated = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (updated) {
          await this.enqueueBookingMail(
            transaction,
            {
              recipientId: updated.learnerId,
              template: 'booking-update',
              dedupeKey: `booking-counter:${updated.id}:${startTime.toISOString()}:${counterPrice}`,
              status: 'counter_proposed',
              detail:
                'مدرس زمان یا مبلغ پیشنهادی جدیدی ارائه کرد. لطفاً پیشنهاد را بررسی کنید.',
              amountRials: counterPrice,
            },
            updated,
          );
        }
        return updated;
      },
      { isolationLevel: 'Serializable' },
    );
    this.outbox?.kick();
    return proposed;
  }

  async acceptCounterPropose(bookingId: string, learnerId: string) {
    const commissionPercent =
      (await this.settings?.getNumber('commission_rate', 12)) ?? 12;
    const accepted = await this.prisma
      .$transaction(
        async (transaction) => {
          await transaction.$queryRaw`
          SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
        `;
          const booking = await transaction.booking.findUnique({
            where: { id: bookingId },
          });
          if (!booking) throw new NotFoundException('Booking not found');

          if (booking.learnerId !== learnerId) {
            throw new ForbiddenException(
              'Only the learner can accept the counter-proposal',
            );
          }
          if (booking.status !== 'counter_proposed') {
            throw new BadRequestException(
              'No active counter-proposal to accept',
            );
          }
          if (
            !booking.counterStartTime ||
            !booking.counterEndTime ||
            booking.counterPrice === null
          ) {
            throw new BadRequestException(
              'Counter-proposal details are missing',
            );
          }
          const counterStart = booking.counterStartTime;
          const counterEnd = booking.counterEndTime;
          const counterPrice = booking.counterPrice;

          // Check tutor availability for counter time
          const conflict = await transaction.booking.findFirst({
            where: {
              id: { not: booking.id },
              tutorId: booking.tutorId,
              status: { in: [...TUTOR_BUSY_STATUSES] },
              startTime: { lt: counterEnd },
              endTime: { gt: counterStart },
            },
          });
          if (conflict) {
            throw new BadRequestException(
              'Tutor no longer has availability for the proposed time',
            );
          }

          const transition = this.transitionBooking(
            bookingStateFromStatus(booking.status),
            'accept',
            'learner',
          );
          if (transition.idempotent) return booking;

          const changed = await transaction.booking.updateMany({
            where: { id: bookingId, status: 'counter_proposed' },
            data: {
              status: bookingStatusFromState(transition.state),
              startTime: counterStart,
              endTime: counterEnd,
              priceTotal: counterPrice,
              commission: Math.round((counterPrice * commissionPercent) / 100),
              tutorShare:
                counterPrice -
                Math.round((counterPrice * commissionPercent) / 100),
              counterStartTime: null,
              counterEndTime: null,
              counterPrice: null,
            },
          });
          if (changed.count !== 1) {
            throw new BadRequestException('Booking state changed unexpectedly');
          }
          const updated = await transaction.booking.findUnique({
            where: { id: bookingId },
          });
          if (updated) {
            await this.enqueueBookingMail(
              transaction,
              {
                recipientId: updated.tutorId,
                template: 'booking-update',
                dedupeKey: `booking-counter-accepted:${updated.id}:tutor`,
                status: 'accepted',
                detail:
                  'زبان‌آموز پیشنهاد متقابل شما را پذیرفت. اکنون منتظر پرداخت باشید.',
                amountRials: updated.priceTotal,
                actionPath: '/dashboard/requests-received',
              },
              updated,
            );
          }
          return updated;
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error) => {
        if (isTutorOverlapError(error)) {
          throw new ConflictException(
            'Tutor already has a booking during this time',
          );
        }
        throw error;
      });
    this.outbox?.kick();
    return accepted;
  }

  async declineCounterPropose(bookingId: string, actorId: string) {
    const declined = await this.prisma.$transaction(
      async (transaction) => {
        const booking = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (!booking) throw new NotFoundException('Booking not found');

        const actor = this.bookingActor(booking, actorId);
        if (actor !== 'learner' && actor !== 'tutor') {
          throw new ForbiddenException(
            'Only participants can decline the counter-proposal',
          );
        }
        if (booking.status !== 'counter_proposed') {
          throw new BadRequestException(
            'No active counter-proposal to decline',
          );
        }

        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'decline',
          actor,
        );
        if (transition.idempotent) return booking;

        const changed = await transaction.booking.updateMany({
          where: { id: bookingId, status: 'counter_proposed' },
          data: {
            status: bookingStatusFromState(transition.state),
            counterStartTime: null,
            counterEndTime: null,
            counterPrice: null,
          },
        });
        if (changed.count !== 1) {
          throw new BadRequestException('Booking state changed unexpectedly');
        }
        const updated = await transaction.booking.findUnique({
          where: { id: bookingId },
        });
        if (updated) {
          const recipientId =
            actor === 'learner' ? updated.tutorId : updated.learnerId;
          await this.enqueueBookingMail(
            transaction,
            {
              recipientId,
              template: 'booking-update',
              dedupeKey: `booking-counter-declined:${updated.id}:${actor}`,
              status: 'pending',
              detail:
                'پیشنهاد متقابل رد شد و درخواست به حالت اولیه بازگشت. می‌توانید زمان یا مبلغ جدیدی پیشنهاد دهید.',
              amountRials: updated.priceTotal,
              actionPath:
                actor === 'learner'
                  ? '/dashboard/requests-received'
                  : '/dashboard/my-classes',
            },
            updated,
          );
        }
        return updated;
      },
      { isolationLevel: 'Serializable' },
    );
    this.outbox?.kick();
    return declined;
  }

  async setSessionLink(
    bookingId: string,
    tutorId: string,
    sessionLink: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { ad: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    if (booking.tutorId !== tutorId) {
      throw new ForbiddenException('Only the tutor can set the session link');
    }

    // Only for online/hybrid paid bookings
    if (!['online', 'both'].includes(booking.ad.deliveryMode)) {
      throw new BadRequestException(
        'Session link only allowed for online or hybrid bookings',
      );
    }
    if (booking.status !== 'paid') {
      throw new BadRequestException(
        'Session link can only be set for paid bookings',
      );
    }

    // Validate HTTPS URL
    try {
      const url = new URL(sessionLink);
      if (url.protocol !== 'https:') {
        throw new BadRequestException('Session link must use HTTPS');
      }
    } catch {
      throw new BadRequestException('Invalid session link URL');
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { sessionLink },
    });
    if (this.outbox) {
      const learner = await this.prisma.user.findUnique({
        where: { id: booking.learnerId },
        select: { email: true, name: true },
      });
      if (learner?.email) {
        await this.outbox.enqueue({
          template: 'session-update',
          to: learner.email,
          userId: booking.learnerId,
          dedupeKey: `session-updated:${booking.id}:${createHash('sha256')
            .update(sessionLink)
            .digest('hex')}`,
          data: {
            recipientName: learner.name,
            actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/my-classes`,
            actionLabel: 'مشاهده کلاس',
            courseTitle: this.snapshotString(booking.adSnapshot, 'courseTitle'),
            counterpartName: this.snapshotString(booking.tutorSnapshot, 'name'),
            startTime: booking.startTime,
            endTime: booking.endTime,
            status: 'paid',
            detail: 'مدرس لینک یا اطلاعات جلسه را به‌روزرسانی کرد.',
            reference: booking.id,
          },
        });
        this.outbox.kick();
      }
    }
    return updated;
  }

  async confirmCompletion(bookingId: string, learnerId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    if (booking.learnerId !== learnerId) {
      throw new ForbiddenException('Only the learner can confirm completion');
    }

    if (booking.status !== 'completed') {
      throw new BadRequestException(
        'Booking must be completed before confirming',
      );
    }

    if (booking.learnerConfirmedAt) {
      throw new BadRequestException('Completion already confirmed');
    }

    // Can only confirm after scheduled end time
    const now = new Date();
    if (now < booking.endTime) {
      throw new BadRequestException(
        'Can only confirm completion after the scheduled end time',
      );
    }

    const confirmed = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { learnerConfirmedAt: new Date() },
    });

    // One-time reminder to rate the class (stopped automatically once a
    // review exists, the booking is disputed, or the learner already rated).
    await this.notificationService.create(
      learnerId,
      'review',
      'زمان ثبت نظر فرا رسید',
      'می‌توانید از صفحه کلاس خود به این کلاس امتیاز بدهید.',
    );

    if (this.outbox) {
      const learner = await this.prisma.user.findUnique({
        where: { id: learnerId },
        select: { email: true, name: true },
      });
      if (learner?.email) {
        await this.outbox.enqueue({
          template: 'review-reminder',
          to: learner.email,
          userId: learnerId,
          dedupeKey: `review-reminder:${booking.id}`,
          data: {
            recipientName: learner.name,
            actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard/my-classes`,
            actionLabel: 'ثبت نظر',
            courseTitle: this.snapshotString(booking.adSnapshot, 'courseTitle'),
            startTime: booking.startTime,
            endTime: booking.endTime,
            reference: booking.id,
          },
        });
        this.outbox.kick();
      }
    }

    return confirmed;
  }

  async completeBooking(bookingId: string, actorId?: string) {
    const completed = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
      `;
      const booking = await transaction.booking.findUnique({
        where: { id: bookingId },
      });
      if (!booking) throw new BadRequestException('Booking not found');
      const transition = this.transitionBooking(
        bookingStateFromStatus(booking.status),
        'complete',
        this.bookingActor(booking, actorId),
      );
      if (transition.idempotent) return booking;
      const updated = await transaction.booking.update({
        where: { id: bookingId },
        data: { status: bookingStatusFromState(transition.state) },
      });
      await this.enqueueBookingMail(
        transaction,
        {
          recipientId: updated.learnerId,
          template: 'booking-update',
          dedupeKey: `booking-completed:${updated.id}:learner`,
          status: 'completed',
          detail:
            'کلاس به پایان رسید. لطفاً پس از پایان جلسه، تکمیل کلاس را تأیید کنید.',
          amountRials: updated.priceTotal,
        },
        updated,
      );
      return updated;
    });
    this.outbox?.kick();
    return completed;
  }

  async cancelBooking(bookingId: string, actorId?: string) {
    const cancelled = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "Booking" WHERE "id" = ${bookingId}::uuid FOR UPDATE
      `;
      const booking = await transaction.booking.findUnique({
        where: { id: bookingId },
        include: { ad: true },
      });

      if (!booking) throw new BadRequestException('Booking not found');

      const now = new Date();
      const hoursUntilStart =
        (booking.startTime.getTime() - now.getTime()) / (1000 * 60 * 60);

      // Determine event based on timing and actor
      let event: BookingEvent;
      const actor = this.bookingActor(booking, actorId);

      if (hoursUntilStart < 0) {
        // Class already started - no-show dispute
        event = 'dispute';
      } else if (hoursUntilStart < 24) {
        // Late cancellation
        event = 'cancel';
      } else {
        // Early cancellation
        event = 'cancel';
      }

      const transition = this.transitionBooking(
        bookingStateFromStatus(booking.status),
        event,
        actor,
      );
      if (transition.idempotent) return booking;

      let refundAmount = booking.priceTotal;
      let tutorRelease = booking.commission;
      if (hoursUntilStart >= 0 && hoursUntilStart < 24) {
        // Late cancellation: 50% refund, 50% tutor release (no commission)
        refundAmount = Math.round(booking.priceTotal * 0.5);
        tutorRelease = Math.round(booking.commission * 0.5);
      } else if (hoursUntilStart < 0) {
        // No-show: tutor gets full share, learner gets nothing
        refundAmount = 0;
        tutorRelease = booking.priceTotal;
      }

      const updated = await transaction.booking.update({
        where: { id: bookingId },
        data: {
          status: bookingStatusFromState(transition.state),
          refundAmount,
          tutorRelease,
        },
      });
      const detail =
        transition.state === 'DISPUTED'
          ? 'زمان کلاس گذشته و وضعیت به اختلاف (عدم حضور) منتقل شد. تیم پشتیبانی بررسی می‌کند.'
          : `کلاس لغو شد. مبلغ بازپرداخت محاسبه‌شده: ${refundAmount} ریال.`;
      await this.enqueueBookingMail(
        transaction,
        {
          recipientId: updated.learnerId,
          template: 'booking-cancellation',
          dedupeKey: `booking-cancelled:${updated.id}:learner`,
          status: transition.state === 'DISPUTED' ? 'disputed' : 'cancelled',
          detail,
          refundRials: refundAmount,
          amountRials: updated.priceTotal,
        },
        updated,
      );
      await this.enqueueBookingMail(
        transaction,
        {
          recipientId: updated.tutorId,
          template: 'booking-cancellation',
          dedupeKey: `booking-cancelled:${updated.id}:tutor`,
          status: transition.state === 'DISPUTED' ? 'disputed' : 'cancelled',
          detail,
          refundRials: refundAmount,
          amountRials: updated.priceTotal,
          actionPath: '/dashboard/requests-received',
        },
        updated,
      );
      return updated;
    });
    this.outbox?.kick();
    return cancelled;
  }

  async getBooking(
    bookingId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        learner: { select: { id: true, name: true, username: true } },
        tutor: { select: { id: true, name: true, username: true } },
        ad: { include: { user: { select: { name: true, username: true } } } },
      },
    });
    if (!booking) throw new BadRequestException('Booking not found');
    if (
      booking.learnerId !== actorId &&
      booking.tutorId !== actorId &&
      !hasPermission(roles, 'bookings:read')
    ) {
      throw new ForbiddenException('You are not a participant in this booking');
    }
    return booking;
  }

  async getUserBookings(
    userId: string,
    role: 'learner' | 'tutor',
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (userId !== actorId && !hasPermission(roles, 'bookings:read')) {
      throw new ForbiddenException('You can only view your own bookings');
    }
    if (role === 'learner') {
      return this.prisma.booking.findMany({
        where: { learnerId: userId },
        include: {
          ad: {
            include: {
              user: {
                select: { name: true, username: true, university: true },
              },
            },
          },
          review: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } else {
      return this.prisma.booking.findMany({
        where: { tutorId: userId },
        include: {
          learner: { select: { id: true, name: true, username: true } },
          ad: true,
          review: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    }
  }

  // Tutor inbox: bookings where tutor is the tutor
  async getTutorInbox(
    tutorId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (tutorId !== actorId && !hasPermission(roles, 'bookings:read')) {
      throw new ForbiddenException('You can only view your own inbox');
    }
    return this.prisma.booking.findMany({
      where: {
        tutorId,
        status: {
          in: [
            'pending',
            'counter_proposed',
            'confirmed',
            'payment_pending',
            'payment_submitted',
            'paid',
          ],
        },
      },
      include: {
        learner: { select: { id: true, name: true, username: true } },
        ad: {
          include: {
            user: { select: { name: true, username: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Learner sent requests: bookings where learner is the learner
  async getLearnerSentRequests(
    learnerId: string,
    actorId: string,
    roles: readonly string[] = [],
  ) {
    if (learnerId !== actorId && !hasPermission(roles, 'bookings:read')) {
      throw new ForbiddenException('You can only view your own requests');
    }
    return this.prisma.booking.findMany({
      where: { learnerId },
      include: {
        ad: {
          include: {
            user: { select: { name: true, username: true, university: true } },
          },
        },
        tutor: { select: { id: true, name: true, username: true } },
        review: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Auto-expire pending and counter_proposed bookings
  async expireOldBookings(hours: number = 48) {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const bookings = await this.prisma.booking.findMany({
      where: {
        status: { in: ['pending', 'counter_proposed'] },
        createdAt: { lt: cutoff },
      },
    });

    for (const booking of bookings) {
      await this.prisma.$transaction(async (transaction) => {
        const transition = this.transitionBooking(
          bookingStateFromStatus(booking.status),
          'expire',
          'system',
        );
        if (!transition.idempotent) {
          const updated = await transaction.booking.update({
            where: { id: booking.id },
            data: { status: bookingStatusFromState(transition.state) },
          });
          const detail = 'درخواست کلاس به دلیل عدم پاسخ در مهلت مقرر منقضی شد.';
          await this.enqueueBookingMail(
            transaction,
            {
              recipientId: updated.learnerId,
              template: 'booking-cancellation',
              dedupeKey: `booking-expired:${updated.id}:learner`,
              status: 'cancelled',
              detail,
              refundRials: 0,
              amountRials: updated.priceTotal,
            },
            updated,
          );
          await this.enqueueBookingMail(
            transaction,
            {
              recipientId: updated.tutorId,
              template: 'booking-cancellation',
              dedupeKey: `booking-expired:${updated.id}:tutor`,
              status: 'cancelled',
              detail,
              refundRials: 0,
              amountRials: updated.priceTotal,
              actionPath: '/dashboard/requests-received',
            },
            updated,
          );
        }
      });
    }
    this.outbox?.kick();

    return { expired: bookings.length };
  }

  private snapshotString(snapshot: unknown, key: string): string | undefined {
    if (!snapshot || typeof snapshot !== 'object') return undefined;
    const value = (snapshot as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : undefined;
  }

  private async enqueueBookingMail(
    tx: Prisma.TransactionClient,
    options: {
      recipientId: string;
      template: 'booking-update' | 'booking-cancellation' | 'session-update';
      dedupeKey: string;
      status?: string | null;
      detail?: string | null;
      refundRials?: number | null;
      amountRials?: number | null;
      actionPath?: string;
    },
    booking: {
      id: string;
      startTime: Date;
      endTime: Date;
      adSnapshot: unknown;
      learnerSnapshot: unknown;
      tutorSnapshot: unknown;
    },
  ) {
    if (!this.outbox) return;
    const user = await tx.user.findUnique({
      where: { id: options.recipientId },
      select: { email: true, name: true },
    });
    if (!user?.email) return;
    const isLearner =
      options.recipientId === (booking.learnerSnapshot as any)?.id;
    await this.outbox.enqueue(
      {
        template: options.template,
        to: user.email,
        userId: options.recipientId,
        dedupeKey: options.dedupeKey,
        data: {
          recipientName: user.name,
          actionUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}${
            options.actionPath || '/dashboard/my-classes'
          }`,
          actionLabel: 'مشاهده کلاس',
          courseTitle: this.snapshotString(booking.adSnapshot, 'courseTitle'),
          counterpartName: isLearner
            ? this.snapshotString(booking.tutorSnapshot, 'name')
            : this.snapshotString(booking.learnerSnapshot, 'name'),
          startTime: booking.startTime,
          endTime: booking.endTime,
          status: options.status,
          detail: options.detail,
          refundRials: options.refundRials ?? null,
          amountRials: options.amountRials ?? null,
          reference: booking.id,
        },
      },
      tx,
    );
  }

  private bookingActor(
    booking: { learnerId: string; tutorId: string },
    actorId?: string,
  ): BookingActor {
    if (!actorId) return 'system';
    if (actorId === booking.learnerId) return 'learner';
    if (actorId === booking.tutorId) return 'tutor';
    throw new ForbiddenException('Actor is not a booking participant');
  }

  private transitionBooking(
    state: ReturnType<typeof bookingStateFromStatus>,
    event: BookingEvent,
    actor: BookingActor,
  ) {
    try {
      return transitionBooking(state, event, actor);
    } catch (error) {
      if (error instanceof BookingTransitionError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
