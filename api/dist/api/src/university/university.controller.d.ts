import UniversityService from './university.service';
import { CreateUniversityDto, SuggestUniversityDto } from './dto/create-university.dto';
export default class UniversityController {
    private universityService;
    constructor(universityService: UniversityService);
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
    createUniversity(dto: CreateUniversityDto, req: any): Promise<{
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
    suggestUniversity(dto: SuggestUniversityDto, req: any): Promise<{
        id: string;
        status: string;
        createdAt: Date;
        name: string;
    }>;
    approveSuggestion(id: string, req: any): Promise<{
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
    rejectUniversity(id: string, body: {
        reason: string;
    }, req: any): Promise<{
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
