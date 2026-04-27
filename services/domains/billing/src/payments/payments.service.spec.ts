import * as crypto from 'node:crypto';
import { PaymentsService } from './payments.service';

describe('PaymentsService.verifyStripeSignature', () => {
  const service = new PaymentsService({} as never);

  it('returns false when signature header is missing', () => {
    expect(service.verifyStripeSignature('{"a":1}', undefined, 'whsec_test')).toBe(false);
  });

  it('verifies a valid v1 signature', () => {
    const body = '{"id":"evt_123","type":"payment_intent.succeeded"}';
    const secret = 'whsec_test_secret';
    const timestamp = '1713830400';
    const signed = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${body}`, 'utf8')
      .digest('hex');
    const header = `t=${timestamp},v1=${signed}`;
    expect(service.verifyStripeSignature(body, header, secret)).toBe(true);
  });

  it('rejects tampered payloads', () => {
    const body = '{"id":"evt_123","type":"payment_intent.succeeded"}';
    const secret = 'whsec_test_secret';
    const timestamp = '1713830400';
    const signed = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${body}`, 'utf8')
      .digest('hex');
    const header = `t=${timestamp},v1=${signed}`;
    const tampered = '{"id":"evt_123","type":"payment_intent.succeeded","amount":999999}';
    expect(service.verifyStripeSignature(tampered, header, secret)).toBe(false);
  });
});
