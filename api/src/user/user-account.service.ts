import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import UserService from './user.service';
import { hasPermission } from '../auth/permissions';
import { decryptField } from '../security/field-encryption';
import { treatEmailAsVerified } from '../config/demo-flags';

@Injectable()
export class UserAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UserService,
  ) {}

  async exportAccount(userId: string, password: string) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          username: true,
          university: true,
          universityId: true,
          major: true,
          biography: true,
          photo: true,
          emailVerified: true,
          status: true,
          deletedAt: true,
          createdAt: true,
          updatedAt: true,
          passwordHash: true,
        },
      });
      if (!user || user.deletedAt) {
        throw new NotFoundException('User not found');
      }

      const confirmed = await this.users.validateUser(
        password,
        user.passwordHash ?? '',
      );
      await transaction.auditLog.create({
        data: {
          userId,
          action: 'account.export.requested',
          targetType: 'user',
          targetId: userId,
          details: JSON.stringify({ passwordConfirmed: confirmed }),
        },
      });
      if (!confirmed) return null;

      const [
        consents,
        bookings,
        ads,
        resources,
        orders,
        sales,
        payments,
        financialTransactions,
        reviews,
        notifications,
        reports,
        payoutAccounts,
        payoutRequests,
        entitlements,
        sessions,
        emailVerifications,
        passwordResets,
        ledgerEntries,
        auditEvents,
      ] = await Promise.all([
        transaction.consent.findMany({
          where: { userId },
          select: { policy: true, version: true, acceptedAt: true },
        }),
        transaction.booking.findMany({
          where: { OR: [{ learnerId: userId }, { tutorId: userId }] },
          select: {
            id: true,
            learnerId: true,
            tutorId: true,
            status: true,
            startTime: true,
            endTime: true,
            priceTotal: true,
            commission: true,
            tutorShare: true,
            refundAmount: true,
            tutorRelease: true,
            createdAt: true,
            payment: {
              select: {
                id: true,
                type: true,
                amount: true,
                commission: true,
                tutorShare: true,
                status: true,
                gatewayFee: true,
                provider: true,
                createdAt: true,
              },
            },
          },
        }),
        transaction.ad.findMany({
          where: { userId },
          select: {
            id: true,
            universityId: true,
            courseTitle: true,
            pricePerHour: true,
            deliveryMode: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        transaction.resource.findMany({
          where: { sellerId: userId },
          select: {
            id: true,
            title: true,
            course: true,
            type: true,
            price: true,
            stock: true,
            status: true,
            commissionSnapshot: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        transaction.resourceOrder.findMany({
          where: { buyerId: userId },
          select: {
            id: true,
            status: true,
            price: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        transaction.resourceOrder.findMany({
          where: { resource: { sellerId: userId } },
          select: { id: true, status: true, price: true, createdAt: true },
        }),
        transaction.payment.findMany({
          where: { createdById: userId },
          select: {
            id: true,
            bookingId: true,
            type: true,
            amount: true,
            commission: true,
            tutorShare: true,
            status: true,
            gatewayFee: true,
            provider: true,
            createdAt: true,
          },
        }),
        transaction.financialTransaction.findMany({
          where: {
            OR: [
              { payment: { createdById: userId } },
              {
                payment: {
                  booking: {
                    OR: [{ learnerId: userId }, { tutorId: userId }],
                  },
                },
              },
            ],
          },
          select: { id: true, type: true, amount: true, createdAt: true },
        }),
        transaction.review.findMany({
          where: { booking: { learnerId: userId } },
          select: {
            id: true,
            bookingId: true,
            rating: true,
            comment: true,
            status: true,
            createdAt: true,
          },
        }),
        transaction.notification.findMany({
          where: { userId },
          select: { id: true, type: true, read: true, createdAt: true },
        }),
        transaction.report.findMany({
          where: { reporterId: userId },
          select: {
            id: true,
            targetType: true,
            reason: true,
            status: true,
            createdAt: true,
          },
        }),
        transaction.payoutAccount.findMany({
          where: { userId },
          select: {
            id: true,
            provider: true,
            reference: true,
            status: true,
            createdAt: true,
          },
        }),
        transaction.payoutRequest.findMany({
          where: { userId },
          select: {
            id: true,
            payoutAccountId: true,
            amount: true,
            status: true,
            createdAt: true,
          },
        }),
        transaction.entitlement.findMany({
          where: { buyerId: userId },
          select: { id: true, orderId: true, status: true, createdAt: true },
        }),
        transaction.session.findMany({
          where: { userId },
          select: {
            id: true,
            createdAt: true,
            expiresAt: true,
            absoluteExpiresAt: true,
            lastActivityAt: true,
            revokedAt: true,
          },
        }),
        transaction.emailVerification.findMany({
          where: { userId },
          select: { id: true, expiresAt: true, used: true, createdAt: true },
        }),
        transaction.passwordReset.findMany({
          where: { userId },
          select: { id: true, expiresAt: true, used: true, createdAt: true },
        }),
        transaction.ledgerEntry.findMany({
          where: { userId },
          select: {
            id: true,
            type: true,
            amount: true,
            description: true,
            relatedType: true,
            createdAt: true,
          },
        }),
        transaction.auditLog.findMany({
          where: { userId },
          select: { id: true, action: true, targetType: true, createdAt: true },
        }),
      ]);

      return {
        confirmed,
        data: {
          profile: {
            id: user.id,
            name: user.name,
            email: user.email,
            username: user.username,
            university: user.university,
            universityId: user.universityId,
            major: user.major,
            biography: user.biography,
            photo: user.photo,
            emailVerified: treatEmailAsVerified(user.emailVerified),
            status: user.status,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
          consents,
          bookings: bookings.map(({ learnerId, tutorId, ...booking }) => ({
            ...booking,
            participantRole: learnerId === userId ? 'learner' : 'tutor',
          })),
          ads,
          resources,
          orders,
          sales,
          payments,
          financialTransactions,
          reviews,
          notifications,
          reports,
          payoutAccounts: payoutAccounts.map((account) => ({
            ...account,
            reference: decryptField(account.reference),
          })),
          payoutRequests,
          entitlements,
          sessions,
          emailVerifications,
          passwordResets,
          ledgerEntries,
          auditEvents,
        },
      };
    });

    if (!result) {
      throw new UnauthorizedException('Password confirmation failed');
    }
    return result.data;
  }

  async requestDeletion(userId: string, password: string) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { id: true, passwordHash: true, deletedAt: true },
      });
      if (!user || user.deletedAt) {
        throw new NotFoundException('User not found');
      }
      const confirmed = await this.users.validateUser(
        password,
        user.passwordHash ?? '',
      );
      await transaction.auditLog.create({
        data: {
          userId,
          action: 'account.deletion.requested',
          targetType: 'user',
          targetId: userId,
          details: JSON.stringify({ passwordConfirmed: confirmed }),
        },
      });
      if (!confirmed) return false;

      const deletedAt = new Date();
      await Promise.all([
        transaction.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: deletedAt, expiresAt: deletedAt },
        }),
        transaction.passwordReset.updateMany({
          where: { userId, used: false },
          data: { used: true },
        }),
        transaction.emailVerification.updateMany({
          where: { userId, used: false },
          data: { used: true },
        }),
        transaction.ad.updateMany({
          where: { userId, deletedAt: null },
          data: { status: 'archived', deletedAt },
        }),
        transaction.resource.updateMany({
          where: { sellerId: userId, deletedAt: null },
          data: { status: 'archived', deletedAt },
        }),
        transaction.review.updateMany({
          where: { booking: { learnerId: userId }, deletedAt: null },
          data: {
            status: 'hidden',
            deletedAt,
            moderationReason: 'Author account deleted',
          },
        }),
      ]);
      await transaction.auditLog.create({
        data: {
          userId,
          action: 'account.deletion.completed',
          targetType: 'user',
          targetId: userId,
        },
      });
      await transaction.user.update({
        where: { id: userId },
        data: {
          name: 'Deleted user',
          email: `deleted+${userId}@example.invalid`,
          username: `deleted-${userId}`,
          university: null,
          universityId: null,
          major: null,
          biography: null,
          photo: null,
          passwordHash: null,
          emailVerified: false,
          adultConfirmedAt: null,
          status: 'deleted',
          deletedAt,
          moderationReason: 'Account deletion requested',
        },
      });
      return true;
    });

    if (!result) {
      throw new UnauthorizedException('Password confirmation failed');
    }
    return { message: 'Account deletion completed' };
  }

  async findUser(userId: string, actorId: string, roles: readonly string[]) {
    if (userId !== actorId && !hasPermission(roles, 'users:read')) {
      throw new ForbiddenException('You can only view your own account');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        username: true,
        university: true,
        universityId: true,
        major: true,
        biography: true,
        photo: true,
        emailVerified: true,
        status: true,
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }
    return user;
  }
}
