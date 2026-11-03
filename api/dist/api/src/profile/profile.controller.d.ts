import ProfileService from './profile.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
export default class ProfileController {
    private profileService;
    constructor(profileService: ProfileService);
    getMyProfile(req: any): Promise<{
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
    getPublicProfile(userId: string): Promise<{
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
    updateMyProfile(req: any, dto: UpdateProfileDto): Promise<{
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
