"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsMetrics = void 0;
exports.calculateRate = calculateRate;
exports.analyticsMetrics = [
    {
        id: 'active_tutoring_ads',
        name: 'Active tutoring ads',
        calculation: 'Count ads published and visible at the daily snapshot.',
        source: 'database_aggregate',
        status: 'draft',
    },
    {
        id: 'ad_view_to_request_conversion',
        name: 'Ad-view-to-class-request conversion',
        calculation: 'Distinct eligible ad views with a subsequent request / eligible distinct ad views in the approved attribution window.',
        source: 'privacy_review_required',
        status: 'blocked',
    },
    {
        id: 'paid_classes_rated',
        name: 'Paid classes that receive a rating',
        calculation: 'Eligible paid classes with a review / eligible paid classes in the same cohort.',
        source: 'database_aggregate',
        status: 'draft',
    },
    {
        id: 'successful_transactions',
        name: 'Successful transactions',
        calculation: 'Count provider-verified, non-reversed class and resource payments in the reporting month.',
        source: 'database_aggregate',
        status: 'draft',
    },
    {
        id: 'ad_posting_time',
        name: 'Time to post an ad',
        calculation: 'Elapsed time from authenticated ad-creation start to successful publication.',
        source: 'privacy_review_required',
        status: 'blocked',
    },
];
function calculateRate(numerator, denominator) {
    if (!Number.isSafeInteger(numerator) ||
        !Number.isSafeInteger(denominator) ||
        numerator < 0 ||
        denominator < 0 ||
        numerator > denominator) {
        throw new RangeError('Rate counts must be non-negative integers with numerator <= denominator');
    }
    if (denominator === 0) {
        return null;
    }
    return numerator / denominator;
}
//# sourceMappingURL=analytics-metrics.js.map