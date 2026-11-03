export type AnalyticsMetric = {
    id: string;
    name: string;
    calculation: string;
    source: 'database_aggregate' | 'privacy_review_required';
    status: 'draft' | 'blocked';
};
export declare const analyticsMetrics: readonly [{
    readonly id: "active_tutoring_ads";
    readonly name: "Active tutoring ads";
    readonly calculation: "Count ads published and visible at the daily snapshot.";
    readonly source: "database_aggregate";
    readonly status: "draft";
}, {
    readonly id: "ad_view_to_request_conversion";
    readonly name: "Ad-view-to-class-request conversion";
    readonly calculation: "Distinct eligible ad views with a subsequent request / eligible distinct ad views in the approved attribution window.";
    readonly source: "privacy_review_required";
    readonly status: "blocked";
}, {
    readonly id: "paid_classes_rated";
    readonly name: "Paid classes that receive a rating";
    readonly calculation: "Eligible paid classes with a review / eligible paid classes in the same cohort.";
    readonly source: "database_aggregate";
    readonly status: "draft";
}, {
    readonly id: "successful_transactions";
    readonly name: "Successful transactions";
    readonly calculation: "Count provider-verified, non-reversed class and resource payments in the reporting month.";
    readonly source: "database_aggregate";
    readonly status: "draft";
}, {
    readonly id: "ad_posting_time";
    readonly name: "Time to post an ad";
    readonly calculation: "Elapsed time from authenticated ad-creation start to successful publication.";
    readonly source: "privacy_review_required";
    readonly status: "blocked";
}];
export declare function calculateRate(numerator: number, denominator: number): number | null;
