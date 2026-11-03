export type PaymentAttemptState = 'new' | 'pending' | 'held' | 'released' | 'refunded' | 'failed' | 'cancelled';
export type PaymentAttemptActor = 'buyer' | 'provider' | 'tutor' | 'finance' | 'system';
export type PaymentAttemptEvent = 'start' | 'pay' | 'fail' | 'cancel' | 'release' | 'refund';
export declare function transitionPaymentAttempt(state: PaymentAttemptState, event: PaymentAttemptEvent, actor: PaymentAttemptActor): {
    state: PaymentAttemptState;
    effects: string[];
    idempotent: boolean;
};
