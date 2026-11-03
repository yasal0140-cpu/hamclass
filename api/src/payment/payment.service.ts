import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type FakePaymentScenario =
  | 'success'
  | 'cancel'
  | 'failure'
  | 'delayed'
  | 'duplicate'
  | 'refund'
  | 'payout';

@Injectable()
export default class PaymentService {
  constructor(private prisma: PrismaService) {}

  async createPayment(data: {
    bookingId?: string;
    resourceOrderId?: string;
    type: 'class' | 'resource';
    amount: number;
    commission: number;
    tutorShare: number;
    provider: string;
    actorId?: string;
  }) {
    const payment = await this.prisma.payment.create({
      data: {
        bookingId: data.bookingId,
        type: data.type,
        amount: data.amount,
        commission: data.commission,
        tutorShare: data.tutorShare,
        status: 'pending',
        provider: data.provider,
        createdById: data.actorId,
      },
      include: {
        booking: {
          include: {
            learner: { select: { id: true, name: true, email: true } },
            tutor: { select: { id: true, name: true, email: true } },
            ad: true,
          },
        },
      },
    });

    return payment;
  }

  async findById(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            learner: { select: { id: true, name: true, username: true } },
            tutor: { select: { id: true, name: true, username: true } },
            ad: true,
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (!payment.booking) {
      throw new BadRequestException(
        'Payment is not associated with a class booking',
      );
    }

    return payment;
  }

  async findByBooking(bookingId: string) {
    return this.prisma.payment.findUnique({
      where: { bookingId },
      include: {
        booking: {
          include: {
            learner: { select: { id: true, name: true, username: true } },
            tutor: { select: { id: true, name: true, username: true } },
            ad: true,
          },
        },
      },
    });
  }

  async confirmPayment(
    paymentId: string,
    providerRef: string,
    gatewayFee?: number,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (!payment.booking) {
      throw new BadRequestException(
        'Payment is not associated with a class booking',
      );
    }

    if (
      ['held', 'released'].includes(payment.status) &&
      payment.providerRef === providerRef
    ) {
      return payment;
    }

    if (payment.status !== 'pending') {
      throw new BadRequestException('Payment already processed');
    }

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'held',
        providerRef,
        gatewayFee,
        updatedAt: new Date(),
      },
    });

    // Create ledger entry for the commission
    await this.prisma.ledgerEntry.create({
      data: {
        userId: payment.booking.tutorId,
        type: 'commission',
        amount: -payment.commission,
        description: `Commission for booking ${payment.bookingId}`,
        relatedId: payment.id,
        relatedType: 'Payment',
      },
    });

    return updated;
  }

  async releasePayment(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (!payment.booking) {
      throw new BadRequestException(
        'Payment is not associated with a class booking',
      );
    }

    if (payment.status === 'released') {
      return payment;
    }

    if (payment.status !== 'held') {
      throw new BadRequestException('Payment is not in held status');
    }

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'released',
        updatedAt: new Date(),
      },
    });

    // Create ledger entry for tutor share release
    await this.prisma.ledgerEntry.create({
      data: {
        userId: payment.booking.tutorId,
        type: 'payout',
        amount: payment.tutorShare,
        description: `Payout for booking ${payment.bookingId}`,
        relatedId: payment.id,
        relatedType: 'Payment',
      },
    });

    return updated;
  }

  async refundPayment(paymentId: string, refundAmount: number) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (!payment.booking) {
      throw new BadRequestException(
        'Payment is not associated with a class booking',
      );
    }

    if (payment.status === 'refunded') {
      return payment;
    }
    if (payment.status !== 'held') {
      throw new BadRequestException('Only held payments can be refunded');
    }
    if (
      !Number.isSafeInteger(refundAmount) ||
      refundAmount < 0 ||
      refundAmount > payment.amount
    ) {
      throw new BadRequestException(
        'Refund amount is outside the payment amount',
      );
    }

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'refunded',
        updatedAt: new Date(),
      },
    });

    // Create ledger entry for refund
    await this.prisma.ledgerEntry.create({
      data: {
        userId: payment.booking.learnerId,
        type: 'refund',
        amount: refundAmount,
        description: `Refund for booking ${payment.bookingId}`,
        relatedId: payment.id,
        relatedType: 'Payment',
      },
    });

    return updated;
  }

  async simulatePayment(paymentId: string, scenario: FakePaymentScenario) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (payment.provider !== 'fake') {
      throw new BadRequestException('Only fake payments can be simulated');
    }

    const providerRef = payment.providerRef ?? `fake_${payment.id}`;
    switch (scenario) {
      case 'success':
        return this.confirmPayment(paymentId, providerRef);
      case 'duplicate':
        await this.confirmPayment(paymentId, providerRef);
        return this.confirmPayment(paymentId, providerRef);
      case 'delayed':
        if (payment.status !== 'pending') {
          throw new BadRequestException('Only pending payments can be delayed');
        }
        return this.prisma.payment.update({
          where: { id: paymentId },
          data: { providerRef },
        });
      case 'cancel':
        return this.failFakePayment(paymentId, payment, 'cancelled');
      case 'failure':
        return this.failFakePayment(paymentId, payment, 'failed');
      case 'refund':
        if (payment.status === 'pending') {
          await this.confirmPayment(paymentId, providerRef);
        }
        return this.refundPayment(paymentId, payment.amount);
      case 'payout':
        if (payment.status === 'pending') {
          await this.confirmPayment(paymentId, providerRef);
        }
        return this.releasePayment(paymentId);
      default:
        throw new BadRequestException('Unknown fake payment scenario');
    }
  }

  private async failFakePayment(
    paymentId: string,
    payment: { status: string },
    status: 'failed' | 'cancelled',
  ) {
    if (payment.status === status) {
      return payment;
    }
    if (payment.status !== 'pending') {
      throw new BadRequestException('Only pending payments can fail or cancel');
    }
    return this.prisma.payment.update({
      where: { id: paymentId },
      data: { status },
    });
  }

  async handleWebhook(
    provider: string,
    providerRef: string,
    status: string,
    gatewayFee?: number,
  ) {
    const payment = await this.prisma.payment.findFirst({
      where: { provider, providerRef },
      include: { booking: true },
    });

    if (!payment) {
      throw new NotFoundException(
        'Payment not found for this provider reference',
      );
    }

    if (status === 'success' || status === 'completed' || status === 'paid') {
      return this.confirmPayment(payment.id, providerRef, gatewayFee);
    } else if (status === 'failed' || status === 'cancelled') {
      if (payment.status === status) {
        return payment;
      }
      if (payment.status !== 'pending') {
        throw new BadRequestException('Payment already processed');
      }
      return this.prisma.payment.update({
        where: { id: payment.id },
        data: { status, updatedAt: new Date() },
      });
    }

    throw new BadRequestException(`Unknown payment status: ${status}`);
  }
}
