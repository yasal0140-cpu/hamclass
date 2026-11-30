import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  isOptionalMailCategory,
  listMailCategories,
  MAIL_CATEGORY_LABELS,
  type MailCategory,
} from './mail.types';
import { maskEmail } from './recipient';
import { verifyUnsubscribeToken } from './unsubscribe-token';

@Injectable()
export class EmailPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  private async disabledFor(userId: string): Promise<string[]> {
    const preference = await this.prisma.emailPreference.findUnique({
      where: { userId },
      select: { disabledCategories: true },
    });
    return preference?.disabledCategories ?? [];
  }

  async listForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const disabled = new Set(await this.disabledFor(userId));
    return {
      email: user.email,
      categories: listMailCategories().map((category) => ({
        category: category.category,
        label: category.label,
        optional: category.optional,
        enabled: category.optional
          ? !disabled.has(category.category)
          : true,
        templates: category.templates,
      })),
    };
  }

  async update(userId: string, category: string, enabled: boolean) {
    if (!isOptionalMailCategory(category)) {
      throw new BadRequestException(
        'Account, security, payment, booking and other essential notices cannot be disabled',
      );
    }
    const preference = await this.prisma.emailPreference.findUnique({
      where: { userId },
    });
    const disabled = new Set(preference?.disabledCategories ?? []);
    if (enabled) disabled.delete(category);
    else disabled.add(category);
    const updated = await this.prisma.emailPreference.upsert({
      where: { userId },
      create: {
        userId,
        disabledCategories: [...disabled],
      },
      update: { disabledCategories: [...disabled] },
    });
    return {
      category,
      label: MAIL_CATEGORY_LABELS[category as MailCategory] ?? category,
      enabled,
      disabledCategories: updated.disabledCategories,
    };
  }

  /**
   * Public, signed one-click unsubscribe. Only optional categories are
   * accepted; a forged/expired token or an essential category is rejected.
   */
  async unsubscribe(token: string | undefined) {
    const payload = verifyUnsubscribeToken(token);
    if (!payload) {
      throw new BadRequestException('Unsubscribe link is invalid or expired');
    }
    if (!isOptionalMailCategory(payload.category)) {
      throw new BadRequestException(
        'Essential account, security and payment notices cannot be unsubscribed',
      );
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const preference = await this.prisma.emailPreference.findUnique({
      where: { userId: user.id },
    });
    const disabled = new Set(preference?.disabledCategories ?? []);
    const alreadyDisabled = disabled.has(payload.category);
    disabled.add(payload.category);
    await this.prisma.emailPreference.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        disabledCategories: [...disabled],
      },
      update: { disabledCategories: [...disabled] },
    });
    return {
      email: maskEmail(user.email),
      category: payload.category,
      label: MAIL_CATEGORY_LABELS[payload.category as MailCategory] ?? payload.category,
      alreadyDisabled,
      message: 'Optional email category unsubscribed',
    };
  }
}
