import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingService } from '../ledger/ledger-posting.service';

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
  constructor(
    private prisma: PrismaService,
    private ledgerPosting: LedgerPostingService,
  ) {}

  async createPayment(data: {
    bookingId?: string;
    resourceOrderId?: string;
    type: 'class' | 'resource';
    amount: number;
    commission: number;
    tutorShare: number;
    provider: string;
    actorId?: string;
    idempotencyKey?: string;
  }) {
    if (
      !Number.isSafeInteger(data.amount) ||
      data.amount <= 0 ||
      !Number.isSafeInteger(data.commission) ||
      data.commission < 0 ||
      !Number.isSafeInteger(data.tutorShare) ||
      data.tutorShare < 0 ||
      data.amount !== data.commission + data.tutorShare
    ) {
      throw new BadRequestException('Invalid payment amount split');
    }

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
        idempotencyKey: data.idempotencyKey,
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

    await this.ledgerPosting.post({
      idempotencyKey: `payment-confirm:${payment.id}`,
      referenceType: 'payment-confirm',
      referenceId: payment.id,
      entries: [
        {
          accountCode: 'provider_clearing',
          accountType: 'asset',
          debit: payment.amount,
          credit: 0,
        },
        {
          accountCode: `tutor_pending:${payment.booking.tutorId}`,
          accountType: 'liability',
          userId: payment.booking.tutorId,
          debit: 0,
          credit: payment.tutorShare,
        },
        {
          accountCode: 'platform_commission',
          accountType: 'revenue',
          debit: 0,
          credit: payment.commission,
        },
      ].filter((entry) => entry.debit > 0 || entry.credit > 0),
    });
    if (gatewayFee && gatewayFee > 0) {
      await this.ledgerPosting.post({
        idempotencyKey: `provider-fee:${payment.id}`,
        referenceType: 'provider-fee',
        referenceId: payment.id,
        entries: [
          {
            accountCode: 'provider_costs',
            accountType: 'expense',
            debit: gatewayFee,
            credit: 0,
          },
          {
            accountCode: 'provider_clearing',
            accountType: 'asset',
            debit: 0,
            credit: gatewayFee,
          },
        ],
      });
    }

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

    await this.ledgerPosting.post({
      idempotencyKey: `payment-release:${payment.id}`,
      referenceType: 'payment-release',
      referenceId: payment.id,
      entries: [
        {
          accountCode: `tutor_pending:${payment.booking.tutorId}`,
          accountType: 'liability',
          userId: payment.booking.tutorId,
          debit: payment.tutorShare,
          credit: 0,
        },
        {
          accountCode: `tutor_withdrawable:${payment.booking.tutorId}`,
          accountType: 'liability',
          userId: payment.booking.tutorId,
          debit: 0,
          credit: payment.tutorShare,
        },
      ],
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

    const tutorRefund = Math.floor(
      (refundAmount * payment.tutorShare) / payment.amount,
    );
    const commissionRefund = refundAmount - tutorRefund;
    const refundEntries = [];
    if (tutorRefund > 0) {
      refundEntries.push({
        accountCode: `tutor_pending:${payment.booking.tutorId}`,
        accountType: 'liability',
        userId: payment.booking.tutorId,
        debit: tutorRefund,
        credit: 0,
      });
    }
    if (commissionRefund > 0) {
      refundEntries.push({
        accountCode: 'platform_commission',
        accountType: 'revenue',
        debit: commissionRefund,
        credit: 0,
      });
    }
    refundEntries.push({
      accountCode: 'provider_clearing',
      accountType: 'asset',
      debit: 0,
      credit: refundAmount,
    });
    await this.ledgerPosting.post({
      idempotencyKey: `payment-refund:${payment.id}`,
      referenceType: 'payment-refund',
      referenceId: payment.id,
      entries: refundEntries,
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
