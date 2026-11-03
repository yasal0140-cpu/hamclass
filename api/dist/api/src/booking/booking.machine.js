"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BookingTransitionError = void 0;
exports.bookingStateFromStatus = bookingStateFromStatus;
exports.bookingStatusFromState = bookingStatusFromState;
exports.transitionBooking = transitionBooking;
class BookingTransitionError extends Error {
}
exports.BookingTransitionError = BookingTransitionError;
const rules = [
    {
        from: 'PENDING',
        event: 'counter_propose',
        actors: ['tutor'],
        to: 'COUNTER_PROPOSED',
        effects: ['record_counter_offer', 'notify_learner'],
    },
    {
        from: 'PENDING',
        event: 'accept',
        actors: ['tutor'],
        to: 'ACCEPTED',
        effects: ['reserve_slot', 'notify_learner'],
    },
    {
        from: 'PENDING',
        event: 'cancel',
        actors: ['learner', 'tutor'],
        to: 'CANCELLED',
        effects: ['release_slot'],
    },
    {
        from: 'PENDING',
        event: 'decline',
        actors: ['tutor'],
        to: 'DECLINED',
        effects: ['release_slot', 'notify_learner'],
    },
    {
        from: 'PENDING',
        event: 'expire',
        actors: ['system'],
        to: 'EXPIRED',
        effects: ['release_slot'],
    },
    {
        from: 'COUNTER_PROPOSED',
        event: 'accept',
        actors: ['learner'],
        to: 'ACCEPTED',
        effects: ['reserve_slot', 'notify_tutor'],
    },
    {
        from: 'COUNTER_PROPOSED',
        event: 'cancel',
        actors: ['learner', 'tutor'],
        to: 'CANCELLED',
        effects: ['release_slot'],
    },
    {
        from: 'COUNTER_PROPOSED',
        event: 'decline',
        actors: ['tutor'],
        to: 'DECLINED',
        effects: ['release_slot', 'notify_learner'],
    },
    {
        from: 'COUNTER_PROPOSED',
        event: 'expire',
        actors: ['system'],
        to: 'EXPIRED',
        effects: ['release_slot'],
    },
    {
        from: 'ACCEPTED',
        event: 'payment_pending',
        actors: ['learner', 'system'],
        to: 'PAYMENT_PENDING',
        effects: ['create_payment_attempt'],
    },
    {
        from: 'ACCEPTED',
        event: 'cancel',
        actors: ['learner', 'tutor'],
        to: 'CANCELLED',
        effects: ['release_slot'],
    },
    {
        from: 'PAYMENT_PENDING',
        event: 'pay',
        actors: ['provider', 'system'],
        to: 'PAID',
        effects: ['post_payment_ledger', 'hold_funds'],
    },
    {
        from: 'PAYMENT_PENDING',
        event: 'cancel',
        actors: ['learner', 'tutor'],
        to: 'CANCELLED',
        effects: ['cancel_payment', 'release_slot'],
    },
    {
        from: 'PAYMENT_PENDING',
        event: 'expire',
        actors: ['system'],
        to: 'EXPIRED',
        effects: ['cancel_payment', 'release_slot'],
    },
    {
        from: 'PAID',
        event: 'complete',
        actors: ['learner', 'tutor', 'system'],
        to: 'COMPLETED',
        effects: ['release_funds'],
    },
    {
        from: 'PAID',
        event: 'dispute',
        actors: ['learner', 'tutor'],
        to: 'DISPUTED',
        effects: ['hold_funds', 'open_report'],
    },
    {
        from: 'PAID',
        event: 'cancel',
        actors: ['moderator', 'system'],
        to: 'CANCELLED',
        effects: ['refund_payment', 'release_slot'],
    },
    {
        from: 'COMPLETED',
        event: 'dispute',
        actors: ['learner', 'tutor'],
        to: 'DISPUTED',
        effects: ['hold_funds', 'open_report'],
    },
    {
        from: 'DISPUTED',
        event: 'resolve_complete',
        actors: ['moderator'],
        to: 'COMPLETED',
        effects: ['release_funds', 'close_report'],
    },
    {
        from: 'DISPUTED',
        event: 'resolve_cancel',
        actors: ['moderator'],
        to: 'CANCELLED',
        effects: ['refund_payment', 'close_report'],
    },
];
function bookingStateFromStatus(status) {
    const states = {
        pending: 'PENDING',
        counter_proposed: 'COUNTER_PROPOSED',
        accepted: 'ACCEPTED',
        confirmed: 'ACCEPTED',
        payment_pending: 'PAYMENT_PENDING',
        paid: 'PAID',
        completed: 'COMPLETED',
        cancelled: 'CANCELLED',
        declined: 'DECLINED',
        expired: 'EXPIRED',
        disputed: 'DISPUTED',
    };
    const state = states[status.toLowerCase()];
    if (!state)
        throw new Error(`Unknown booking status: ${status}`);
    return state;
}
function bookingStatusFromState(state) {
    return state === 'ACCEPTED' ? 'confirmed' : state.toLowerCase();
}
function transitionBooking(state, event, actor) {
    const repeated = rules.find((rule) => rule.to === state && rule.event === event && rule.actors.includes(actor));
    if (repeated) {
        return { state, effects: [], idempotent: true };
    }
    const rule = rules.find((candidate) => candidate.from === state &&
        candidate.event === event &&
        candidate.actors.includes(actor));
    if (!rule) {
        throw new BookingTransitionError(`Forbidden booking transition: ${state}/${event}/${actor}`);
    }
    return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
//# sourceMappingURL=booking.machine.js.map