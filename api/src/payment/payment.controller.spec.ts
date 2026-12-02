import { UnauthorizedException } from '@nestjs/common';
import PaymentController from './payment.controller';

function createController() {
  const service = { handleWebhook: jest.fn().mockResolvedValue({ ok: true }) };
  const controller = new PaymentController(service as never);
  return { controller, service };
}

describe('PaymentController webhook', () => {
  const originalSecret = process.env.PAYMENT_WEBHOOK_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
    else process.env.PAYMENT_WEBHOOK_SECRET = originalSecret;
  });

  const body = {
    provider: 'fake',
    providerRef: 'fake_ref_1',
    status: 'success' as const,
  };

  it('fails closed when the webhook secret is not configured', async () => {
    delete process.env.PAYMENT_WEBHOOK_SECRET;
    const { controller, service } = createController();

    await expect(controller.webhook(body, 'anything')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(service.handleWebhook).not.toHaveBeenCalled();
  });

  it('rejects a missing or wrong shared secret', async () => {
    process.env.PAYMENT_WEBHOOK_SECRET = 'expected-secret';
    const { controller, service } = createController();

    await expect(controller.webhook(body, undefined)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      controller.webhook(body, 'wrong-secret'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(service.handleWebhook).not.toHaveBeenCalled();
  });

  it('accepts the configured secret and forwards validated fields', async () => {
    process.env.PAYMENT_WEBHOOK_SECRET = 'expected-secret';
    const { controller, service } = createController();

    const result = await controller.webhook(
      { ...body, gatewayFee: 5000, idempotencyKey: 'callback-1' },
      'expected-secret',
    );

    expect(result).toEqual({ ok: true });
    expect(service.handleWebhook).toHaveBeenCalledWith(
      'fake',
      'fake_ref_1',
      'success',
      5000,
      'callback-1',
    );
  });
});
