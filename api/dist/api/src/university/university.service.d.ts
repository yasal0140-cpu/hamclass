import { PrismaService } from '../prisma/prisma.service';
import { CreateUniversityDto, SuggestUniversityDto } from './dto/create-university.dto';
export default class UniversityService {
    private prisma;
    constructor(prisma: PrismaService);
    listUniversities(search?: string): Promise<{
        id: string;
        name: string;
        slug: string;
        city: string | null;
        country: string;
        aliases: {
            name: string;
        }[];
        _count: {
            ads: number;
        };
    }[]>;
    getUniversity(id: string): Promise<{
        courses: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            universityId: string;
            isActive: boolean;
            title: string;
            code: string | null;
        }[];
        aliases: {
            id: string;
            createdAt: Date;
            universityId: string;
            name: string;
            normalizedName: string;
        }[];
        _count: {
            ads: number;
        };
    } & {
        id: string;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        slug: string;
        city: string | null;
        country: string;
        isActive: boolean;
    }>;
    createUniversity(dto: CreateUniversityDto, adminId: string): Promise<{
        id: string;
        moderationReason: string | null;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        slug: string;
        city: string | null;
        country: string;
        isActive: boolean;
    }>;
    suggestUniversity(dto: SuggestUniversityDto, userId: string): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        name: string;
    }>;
    listSuggestions(): Promise<({
        submittedBy: {
            id: string;
            username: string;
        };
    } & {
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        city: string | null;
        country: string;
        reason: string | null;
        normalizedName: string;
        reviewReason: string | null;
        submittedById: string;
        reviewedById: string | null;
        approvedUniversityId: string | null;
    })[]>;
    approveSuggestion(id: string, adminId: string): Promise<{
        suggestion: {
            id: string;
            status: string;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            city: string | null;
            country: string;
            reason: string | null;
            normalizedName: string;
            reviewReason: string | null;
            submittedById: string;
            reviewedById: string | null;
            approvedUniversityId: string | null;
        };
        university: {
            id: string;
            moderationReason: string | null;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            slug: string;
            city: string | null;
            country: string;
            isActive: boolean;
        };
    }>;
    rejectSuggestion(id: string, adminId: string, reason?: string): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        city: string | null;
        country: string;
        reason: string | null;
        normalizedName: string;
        reviewReason: string | null;
        submittedById: string;
        reviewedById: string | null;
        approvedUniversityId: string | null;
    }>;
}
