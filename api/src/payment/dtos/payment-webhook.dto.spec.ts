import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaymentWebhookDto } from './payment-webhook.dto';

describe('PaymentWebhookDto', () => {
  it('accepts every supported provider status', async () => {
    for (const status of [
      'success',
      'completed',
      'paid',
      'failed',
      'cancelled',
    ]) {
      const dto = plainToInstance(PaymentWebhookDto, {
        provider: 'fake',
        providerRef: 'ref',
        status,
      });
      await expect(validate(dto)).resolves.toHaveLength(0);
    }
  });

  it('rejects unknown statuses and malformed fees/refs', async () => {
    const dto = plainToInstance(PaymentWebhookDto, {
      provider: 'fake',
      providerRef: '',
      status: 'chargeback',
      gatewayFee: -1,
    });
    const errors = await validate(dto);
    const fields = errors.map((error) => error.property);
    expect(fields).toEqual(
      expect.arrayContaining(['providerRef', 'status', 'gatewayFee']),
    );
  });
});
