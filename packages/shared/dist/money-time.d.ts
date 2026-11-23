export declare function rialsToToman(rials: number): number;
export declare function calculateClassAmounts(grossRials: number, commissionPercent?: number): {
    grossRials: number;
    commissionRials: number;
    tutorShareRials: number;
};
export declare function parseUtcInstant(value: string): Date;
export declare function formatTehranTime(instant: Date): string;
export declare function formatToman(rials: number): string;
export declare function formatJalaliDate(date: Date): string;
export declare function jalaliDateToGregorian(value: string): string;
export declare function tehranDateTimeToUtc(gregorianDate: string, time: string): string;
export declare function containsProhibitedPublicText(value: string): boolean;
