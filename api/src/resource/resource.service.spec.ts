import { BadRequestException } from '@nestjs/common';
import ResourceService from './resource.service';

describe('ResourceService stock reservation', () => {
  let stock: number;
  const orders = new Map<string, { id: string; idempotencyKey: string }>();
  const transaction = {
    resourceOrder: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    resource: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
    },
    user: { findUnique: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn(),
    resource: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  let service: ResourceService;

  beforeEach(() => {
    jest.clearAllMocks();
    stock = 1;
    orders.clear();
    transaction.resourceOrder.findUnique.mockImplementation(
      async ({ where }: { where: { idempotencyKey: string } }) =>
        orders.get(where.idempotencyKey) ?? null,
    );
    transaction.resourceOrder.create.mockImplementation(
      async ({ data }: { data: { idempotencyKey: string } }) => {
        const order = { id: `order-${orders.size + 1}`, ...data };
        orders.set(data.idempotencyKey, order);
        return order;
      },
    );
    transaction.resource.updateMany.mockImplementation(async () => {
      if (stock < 1) {
        return { count: 0 };
      }
      stock -= 1;
      return { count: 1 };
    });
    transaction.resource.findUnique.mockResolvedValue({
      id: 'resource-1',
      title: 'Notes',
      course: 'Calculus',
      type: 'notes',
      price: 500,
      seller: { id: 'seller-1', name: 'Seller', username: 'seller' },
    });
    transaction.user.findUnique.mockResolvedValue({
      id: 'buyer-1',
      name: 'Buyer',
      username: 'buyer',
    });
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    service = new ResourceService(prisma as any);
  });

  it('reserves the last unit for only one concurrent order', async () => {
    const results = await Promise.allSettled([
      service.createOrder('buyer-1', 'resource-1', 'checkout-1'),
      service.createOrder('buyer-2', 'resource-1', 'checkout-2'),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    expect(stock).toBe(0);
    expect(transaction.resourceOrder.create).toHaveBeenCalledTimes(1);
  });

  it('returns the original order for a repeated idempotency key without decrementing stock', async () => {
    const order = await service.createOrder(
      'buyer-1',
      'resource-1',
      'checkout-1',
    );
    const repeated = await service.createOrder(
      'buyer-1',
      'resource-1',
      'checkout-1',
    );

    expect(repeated).toEqual(order);
    expect(stock).toBe(0);
    expect(transaction.resource.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects reusing an order idempotency key for different details', async () => {
    await service.createOrder('buyer-1', 'resource-1', 'checkout-1');

    await expect(
      service.createOrder('buyer-2', 'resource-1', 'checkout-1'),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.resource.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects a reservation when no stock remains', async () => {
    stock = 0;

    await expect(
      service.createOrder('buyer-1', 'resource-1', 'checkout-1'),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.resourceOrder.create).not.toHaveBeenCalled();
  });

  it('allows only the seller to update a resource', async () => {
    prisma.resource.findUnique.mockResolvedValue({
      sellerId: 'seller-1',
      deletedAt: null,
    });

    await expect(
      service.update('resource-1', 'buyer-1', { title: 'Edited title' }),
    ).rejects.toThrow('Only the seller can update this resource');
    expect(prisma.resource.update).not.toHaveBeenCalled();

    await service.update('resource-1', 'seller-1', { title: 'Edited title' });
    expect(prisma.resource.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'resource-1', sellerId: 'seller-1' },
        data: { title: 'Edited title' },
      }),
    );
  });

  it('allows only the seller to soft-delete a resource', async () => {
    prisma.resource.findUnique.mockResolvedValue({
      sellerId: 'seller-1',
      deletedAt: null,
    });

    await expect(service.delete('resource-1', 'buyer-1')).rejects.toThrow(
      'Only the seller can delete this resource',
    );
    expect(prisma.resource.update).not.toHaveBeenCalled();
  });
});
