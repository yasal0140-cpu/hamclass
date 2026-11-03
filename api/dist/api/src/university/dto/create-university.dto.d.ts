export declare class CreateUniversityDto {
    name: string;
    slug: string;
    city?: string;
    country?: string;
    isActive?: boolean;
}
export declare class SuggestUniversityDto {
    name: string;
    city?: string;
    country?: string;
    reason?: string;
}
