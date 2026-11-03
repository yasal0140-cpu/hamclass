"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const resource_service_1 = __importDefault(require("./resource.service"));
describe('ResourceService stock reservation', () => {
    let stock;
    const orders = new Map();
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
    };
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        stock = 1;
        orders.clear();
        transaction.resourceOrder.findUnique.mockImplementation(async ({ where }) => orders.get(where.idempotencyKey) ?? null);
        transaction.resourceOrder.create.mockImplementation(async ({ data }) => {
            const order = { id: `order-${orders.size + 1}`, ...data };
            orders.set(data.idempotencyKey, order);
            return order;
        });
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
        prisma.$transaction.mockImplementation(async (callback) => callback(transaction));
        service = new resource_service_1.default(prisma);
    });
    it('reserves the last unit for only one concurrent order', async () => {
        const results = await Promise.allSettled([
            service.createOrder('buyer-1', 'resource-1', 'checkout-1'),
            service.createOrder('buyer-2', 'resource-1', 'checkout-2'),
        ]);
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
        expect(stock).toBe(0);
        expect(transaction.resourceOrder.create).toHaveBeenCalledTimes(1);
    });
    it('returns the original order for a repeated idempotency key without decrementing stock', async () => {
        const order = await service.createOrder('buyer-1', 'resource-1', 'checkout-1');
        const repeated = await service.createOrder('buyer-1', 'resource-1', 'checkout-1');
        expect(repeated).toEqual(order);
        expect(stock).toBe(0);
        expect(transaction.resource.updateMany).toHaveBeenCalledTimes(1);
    });
    it('rejects reusing an order idempotency key for different details', async () => {
        await service.createOrder('buyer-1', 'resource-1', 'checkout-1');
        await expect(service.createOrder('buyer-2', 'resource-1', 'checkout-1')).rejects.toThrow(common_1.BadRequestException);
        expect(transaction.resource.updateMany).toHaveBeenCalledTimes(1);
    });
    it('rejects a reservation when no stock remains', async () => {
        stock = 0;
        await expect(service.createOrder('buyer-1', 'resource-1', 'checkout-1')).rejects.toThrow(common_1.BadRequestException);
        expect(transaction.resourceOrder.create).not.toHaveBeenCalled();
    });
});
//# sourceMappingURL=resource.service.spec.js.map