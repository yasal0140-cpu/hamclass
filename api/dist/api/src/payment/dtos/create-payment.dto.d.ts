export default interface CreatePaymentDto {
    bookingId?: string;
    resourceOrderId?: string;
    type: 'class' | 'resource';
    amount: number;
    provider: string;
}
