export type ResourceOrderState = 'new' | 'pending' | 'paid' | 'completed' | 'cancelled';
export type ResourceOrderActor = 'buyer' | 'seller' | 'provider' | 'system';
export type ResourceOrderEvent = 'create' | 'pay' | 'complete' | 'cancel' | 'refund';
export declare function transitionResourceOrder(state: ResourceOrderState, event: ResourceOrderEvent, actor: ResourceOrderActor): {
    state: ResourceOrderState;
    effects: string[];
    idempotent: boolean;
};
