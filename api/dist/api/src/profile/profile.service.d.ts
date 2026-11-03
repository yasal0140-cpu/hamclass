import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
export default class ProfileService {
    private prisma;
    constructor(prisma: PrismaService);
    getProfile(userId: string): Promise<{
        id: string;
        name: string | null;
        username: string;
        university: string | null;
        universityId: string | null;
        major: string | null;
        biography: string | null;
        createdAt: Date;
        activeAds: {
            id: string;
            courseTitle: string;
            pricePerHour: number;
            deliveryMode: string;
            status: string;
            createdAt: Date;
        }[];
        reviews: {
            id: string;
            rating: number;
            comment: string | null;
            createdAt: Date;
        }[];
        averageRating: number;
        reviewCount: number;
    }>;
    updateProfile(userId: string, dto: UpdateProfileDto): Promise<{
        id: string;
        university: string | null;
        updatedAt: Date;
        universityId: string | null;
        name: string | null;
        username: string;
        major: string | null;
        biography: string | null;
    }>;
}
