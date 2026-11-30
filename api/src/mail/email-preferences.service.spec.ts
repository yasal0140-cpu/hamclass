import { EmailPreferencesService } from './email-preferences.service';
import { createUnsubscribeToken } from './unsubscribe-token';

function createPrismaMock() {
  return {
    user: { findUnique: jest.fn() },
    emailPreference: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
  };
}

describe('EmailPreferencesService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: EmailPreferencesService;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-unsubscribe-secret';
  });

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new EmailPreferencesService(prisma as any);
  });

  it('lists optional categories and forces essential categories enabled', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'learner@example.com',
      name: 'Learner',
    });
    prisma.emailPreference.findUnique.mockResolvedValue({
      disabledCategories: ['review'],
    });

    const result = await service.listForUser('user-1');

    const review = result.categories.find(
      (category) => category.category === 'review',
    );
    const security = result.categories.find(
      (category) => category.category === 'security',
    );
    expect(review).toMatchObject({ optional: true, enabled: false });
    expect(security).toMatchObject({ optional: false, enabled: true });
  });

  it('refuses to disable account/security/payment categories', async () => {
    await expect(
      service.update('user-1', 'security', false),
    ).rejects.toThrow('cannot be disabled');
    expect(prisma.emailPreference.upsert).not.toHaveBeenCalled();
  });

  it('disables and re-enables the optional review category', async () => {
    prisma.emailPreference.findUnique.mockResolvedValue(null);
    prisma.emailPreference.upsert.mockResolvedValue({
      disabledCategories: ['review'],
    });

    const disabled = await service.update('user-1', 'review', false);
    expect(disabled).toMatchObject({ category: 'review', enabled: false });
    expect(prisma.emailPreference.upsert).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      create: { userId: 'user-1', disabledCategories: ['review'] },
      update: { disabledCategories: ['review'] },
    });

    prisma.emailPreference.findUnique.mockResolvedValue({
      disabledCategories: ['review'],
    });
    prisma.emailPreference.upsert.mockResolvedValue({
      disabledCategories: [],
    });
    const enabled = await service.update('user-1', 'review', true);
    expect(enabled).toMatchObject({ category: 'review', enabled: true });
  });

  it('accepts a signed optional unsubscribe token', async () => {
    const token = createUnsubscribeToken('user-1', 'review');
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'learner@example.com',
    });
    prisma.emailPreference.findUnique.mockResolvedValue(null);
    prisma.emailPreference.upsert.mockResolvedValue({
      disabledCategories: ['review'],
    });

    const result = await service.unsubscribe(token);

    expect(result).toMatchObject({
      email: 'l***@example.com',
      category: 'review',
      alreadyDisabled: false,
    });
    expect(prisma.emailPreference.upsert).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      create: { userId: 'user-1', disabledCategories: ['review'] },
      update: { disabledCategories: ['review'] },
    });
  });

  it('rejects tampered, expired and essential-category tokens', async () => {
    const valid = createUnsubscribeToken('user-1', 'review');
    const [payload, signature] = valid.split('.');
    const tampered = `${payload}.${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
    await expect(service.unsubscribe(tampered)).rejects.toThrow(
      'invalid or expired',
    );

    const expired = createUnsubscribeToken(
      'user-1',
      'review',
      Date.now() - 40 * 24 * 60 * 60 * 1000,
    );
    await expect(service.unsubscribe(expired)).rejects.toThrow(
      'invalid or expired',
    );

    const essential = createUnsubscribeToken('user-1', 'security');
    await expect(service.unsubscribe(essential)).rejects.toThrow(
      'cannot be unsubscribed',
    );
  });
});
