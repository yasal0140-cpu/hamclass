export type BookingState = 'PENDING' | 'COUNTER_PROPOSED' | 'ACCEPTED' | 'PAYMENT_PENDING' | 'PAID' | 'COMPLETED' | 'CANCELLED' | 'DECLINED' | 'EXPIRED' | 'DISPUTED';
export type BookingActor = 'learner' | 'tutor' | 'provider' | 'system' | 'moderator';
export type BookingEvent = 'counter_propose' | 'accept' | 'payment_pending' | 'pay' | 'complete' | 'cancel' | 'decline' | 'expire' | 'dispute' | 'resolve_complete' | 'resolve_cancel';
export declare class BookingTransitionError extends Error {
}
export declare function bookingStateFromStatus(status: string): BookingState;
export declare function bookingStatusFromState(state: BookingState): string;
export declare function transitionBooking(state: BookingState, event: BookingEvent, actor: BookingActor): {
    state: BookingState;
    effects: string[];
    idempotent: boolean;
};
