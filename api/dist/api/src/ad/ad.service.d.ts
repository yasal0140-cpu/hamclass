import { PrismaService } from '../prisma/prisma.service';
export default class AdService {
    private prisma;
    constructor(prisma: PrismaService);
    findById(adId: string): Promise<{
        user: {
            id: string;
            name: string | null;
            username: string;
        };
    } & {
        id: string;
        university: string | null;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        universityId: string;
    }>;
    findAll(university?: string, courseTitle?: string): Promise<({
        user: {
            id: string;
            university: string | null;
            name: string | null;
        };
    } & {
        id: string;
        university: string | null;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        universityId: string;
    })[]>;
    findByUser(userId: string): Promise<{
        id: string;
        university: string | null;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        universityId: string;
    }[]>;
    create(data: {
        userId: string;
        universityId: string;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
    }): Promise<{
        id: string;
        university: string | null;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        universityId: string;
    }>;
    update(adId: string, data: {
        courseTitle?: string;
        pricePerHour?: number;
        deliveryMode?: string;
        status?: string;
    }, userId: string): Promise<{
        id: string;
        university: string | null;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        universityId: string;
    }>;
    delete(adId: string, userId: string): Promise<{
        id: string;
        university: string | null;
        courseTitle: string;
        pricePerHour: number;
        deliveryMode: string;
        status: string;
        deletedAt: Date | null;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        universityId: string;
    }>;
}
