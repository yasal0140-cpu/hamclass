import { NotFoundException } from '@nestjs/common';
import NotificationService from './notification.service';

describe('NotificationService ownership', () => {
  const prisma = {
    notification: {
      create: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
  };
  const service = new NotificationService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('creates notifications for the authenticated user supplied by the controller', async () => {
    await service.create('owner-1', 'system', 'Title', 'Message');
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'owner-1',
        type: 'system',
        title: 'Title',
        message: 'Message',
      },
    });
  });

  it('does not mark another user notification as read', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.markAsRead('notification-1', 'owner-2'),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'notification-1', userId: 'owner-2' },
      data: { read: true },
    });
  });

  it.each(['owner-1', 'owner-2'])(
    'always scopes notification lists to the authenticated user %s',
    async (userId) => {
      await service.getAll(userId);
      await service.getUnread(userId);

      expect(prisma.notification.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ where: { userId } }),
      );
      expect(prisma.notification.findMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ where: { userId, read: false } }),
      );
    },
  );
});
