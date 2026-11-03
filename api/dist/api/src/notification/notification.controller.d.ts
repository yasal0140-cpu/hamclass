import NotificationService from './notification.service';
export default class NotificationController {
    private notificationService;
    constructor(notificationService: NotificationService);
    create(body: {
        userId: string;
        type: string;
        title: string;
        message: string;
    }): Promise<{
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
