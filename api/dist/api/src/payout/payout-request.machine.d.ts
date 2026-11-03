export type PayoutState = 'new' | 'pending' | 'approved' | 'processing' | 'paid' | 'rejected' | 'cancelled';
export type PayoutActor = 'tutor' | 'finance' | 'system';
export type PayoutEvent = 'reserve' | 'approve' | 'start' | 'pay' | 'reject' | 'cancel';
export declare function transitionPayoutRequest(state: PayoutState, event: PayoutEvent, actor: PayoutActor): {
    state: PayoutState;
    effects: string[];
    idempotent: boolean;
};
