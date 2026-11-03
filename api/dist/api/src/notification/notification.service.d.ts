import { PrismaService } from '../prisma/prisma.service';
export default class NotificationService {
    private prisma;
    constructor(prisma: PrismaService);
    create(userId: string, type: string, title: string, message: string): Promise<{
        id: string;
        createdAt: Date;
        userId: string;
        type: string;
        title: string;
        message: string;
        read: boolean;
    }>;
    markAsRead(notificationId: string): Promise<{
        id: string;
        createdAt: Date;
        userId: string;
        type: string;
        title: string;
        message: string;
        read: boolean;
    }>;
    getUnread(userId: string): Promise<{
        id: string;
        createdAt: Date;
        userId: string;
        type: string;
        title: string;
        message: string;
        read: boolean;
    }[]>;
    getAll(userId: string): Promise<{
        id: string;
        createdAt: Date;
        userId: string;
        type: string;
        title: string;
        message: string;
        read: boolean;
    }[]>;
}
