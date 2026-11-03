import AdService from './ad.service';
import { CreateAdDto } from './dto/create-ad.dto';
export default class AdController {
    private adService;
    constructor(adService: AdService);
    create(dto: CreateAdDto, req: any): Promise<{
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
    findMyAds(req: any): Promise<{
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
    findOne(adId: string): Promise<{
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
    update(adId: string, data: any, req: any): Promise<{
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
    remove(adId: string, req: any): Promise<{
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
