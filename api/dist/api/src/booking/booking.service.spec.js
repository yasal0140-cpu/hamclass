"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const booking_service_1 = __importDefault(require("./booking.service"));
const mockPrismaService = {
    user: {
        findUnique: jest.fn(),
    },
    booking: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
};
const mockAdService = {
    findById: jest.fn(),
};
describe('BookingService', () => {
    let service;
    beforeEach(() => {
        jest.clearAllMocks();
        mockPrismaService.$queryRaw.mockResolvedValue([]);
        mockPrismaService.$transaction.mockImplementation(async (callback) => callback(mockPrismaService));
        service = new booking_service_1.default(mockPrismaService, mockAdService);
    });
    it('allows only one concurrent acceptance for overlapping tutor time', async () => {
        const startTime = new Date('2026-01-15T10:00:00Z');
        const endTime = new Date('2026-01-15T11:00:00Z');
        const rows = [
            {
                id: 'booking-1',
                learnerId: 'learner-1',
                tutorId: 'tutor-1',
                status: 'pending',
                startTime,
                endTime,
            },
            {
                id: 'booking-2',
                learnerId: 'learner-2',
                tutorId: 'tutor-1',
                status: 'pending',
                startTime,
                endTime,
            },
        ];
        mockPrismaService.booking.findFirst.mockImplementation(async ({ where, }) => rows.find((booking) => booking.id !== where.id.not &&
            booking.tutorId === where.tutorId &&
            ['confirmed', 'completed', 'disputed'].includes(booking.status) &&
            booking.startTime < where.startTime.lt &&
            booking.endTime > where.endTime.gt));
        mockPrismaService.booking.updateMany.mockImplementation(async ({ where, data, }) => {
            const booking = rows.find((item) => item.id === where.id);
            const conflict = rows.find((item) => item.id !== where.id &&
                item.tutorId === rows[0].tutorId &&
                ['confirmed', 'completed', 'disputed'].includes(item.status) &&
                item.startTime < endTime &&
                item.endTime > startTime);
            if (!booking || booking.status !== where.status || conflict) {
                return { count: 0 };
            }
            booking.status = data.status;
            return { count: 1 };
        });
        mockPrismaService.booking.findUnique.mockImplementation(async ({ where }) => rows.find((booking) => booking.id === where.id));
        const results = await Promise.allSettled([
            service.confirmBooking('booking-1', 'tutor-1'),
            service.confirmBooking('booking-2', 'tutor-1'),
        ]);
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    });
    it('should be defined', () => {
        expect(service).toBeDefined();
    });
    it('rejects booking acceptance by a non-tutor participant', async () => {
        mockPrismaService.booking.findUnique.mockResolvedValue({
            id: 'booking-1',
            learnerId: 'learner-1',
            tutorId: 'tutor-1',
            status: 'pending',
            startTime: new Date('2026-01-15T10:00:00Z'),
            endTime: new Date('2026-01-15T11:00:00Z'),
        });
        await expect(service.confirmBooking('booking-1', 'learner-1')).rejects.toThrow(common_1.BadRequestException);
        expect(mockPrismaService.booking.updateMany).not.toHaveBeenCalled();
    });
    describe('createBooking', () => {
        const ad = {
            id: 'ad_1',
            userId: 'tutor_1',
            status: 'active',
            pricePerHour: 500000,
            user: { id: 'tutor_1', name: 'Tutor', username: 'tutor' },
            courseTitle: 'Calculus',
            universityId: 'university_1',
            deliveryMode: 'online',
        };
        it('should create a booking with correct commission calculation', async () => {
            mockAdService.findById.mockResolvedValue(ad);
            mockPrismaService.booking.findFirst.mockResolvedValue(null);
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'learner_1',
                name: 'Learner',
                username: 'learner',
            });
            mockPrismaService.booking.create.mockResolvedValue({
                id: 'booking_1',
                learnerId: 'learner_1',
                tutorId: 'tutor_1',
                adId: 'ad_1',
                status: 'pending',
                priceTotal: 1000000,
                commission: 120000,
                tutorShare: 880000,
            });
            const start = new Date('2026-01-15T10:00:00Z');
            const end = new Date('2026-01-15T12:00:00Z');
            const result = await service.createBooking('learner_1', 'ad_1', start, end);
            expect(result.priceTotal).toBe(1000000);
            expect(result.commission).toBe(120000);
            expect(result.tutorShare).toBe(880000);
            expect(mockPrismaService.booking.create).toHaveBeenCalledWith(expect.objectContaining({
                data: expect.objectContaining({
                    commissionPolicySnapshot: expect.objectContaining({
                        rateBps: 1200,
                    }),
                    learnerSnapshot: {
                        id: 'learner_1',
                        name: 'Learner',
                        username: 'learner',
                    },
                    tutorSnapshot: {
                        id: 'tutor_1',
                        name: 'Tutor',
                        username: 'tutor',
                    },
                }),
            }));
        });
        it('should throw BadRequestException when ad is not found or inactive', async () => {
            mockAdService.findById.mockResolvedValue(null);
            await expect(service.createBooking('learner_1', 'nonexistent', new Date(), new Date())).rejects.toThrow(common_1.BadRequestException);
        });
        it('should throw BadRequestException when user already has booking for this ad', async () => {
            mockAdService.findById.mockResolvedValue(ad);
            mockPrismaService.booking.findFirst.mockResolvedValue({ id: 'existing' });
            await expect(service.createBooking('learner_1', 'ad_1', new Date(), new Date())).rejects.toThrow(common_1.BadRequestException);
        });
    });
});
//# sourceMappingURL=booking.service.spec.js.map