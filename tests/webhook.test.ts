import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseMovement, verifySignature } from '@/server/integrations/fiat-rail-webhook';

const secret = 'test-secret';
const body = JSON.stringify({ direction: 'INBOUND', amount: 100000.37, counterpartyName: 'Juan Perez', counterpartyCuit: '20-12345678-6', id: 'mov-1' });

describe('fiat rail webhook signature', () => {
  const hex = createHmac('sha256', secret).update(body).digest('hex');
  const b64 = createHmac('sha256', secret).update(body).digest('base64');

  it('accepts hex, base64 and sha256= forms', () => {
    expect(verifySignature(body, hex, secret)).toBe(true);
    expect(verifySignature(body, `sha256=${hex}`, secret)).toBe(true);
    expect(verifySignature(body, b64, secret)).toBe(true);
  });

  it('accepts Stripe-style timestamped signatures', () => {
    const sig = createHmac('sha256', secret).update(`1700000000.${body}`).digest('hex');
    expect(verifySignature(body, `t=1700000000,v1=${sig}`, secret)).toBe(true);
  });

  it('rejects a wrong or missing signature and a tampered body', () => {
    expect(verifySignature(body, null, secret)).toBe(false);
    const flipped = hex.slice(0, -1) + (hex.endsWith('0') ? '1' : '0');
    expect(verifySignature(body, flipped, secret)).toBe(false);
    expect(verifySignature(`${body} `, hex, secret)).toBe(false);
    expect(verifySignature(body, hex, 'other')).toBe(false);
  });
});

describe('fiat rail movement parser', () => {
  it('reads a flat inbound movement', () => {
    const m = parseMovement(JSON.parse(body));
    expect(m).toMatchObject({ direction: 'INBOUND', amountMinor: 10_000_037, counterpartyCuit: '20123456786', movementId: 'mov-1', counterpartyName: 'Juan Perez' });
  });

  it('reads a nested event with Spanish names', () => {
    const m = parseMovement({ event: 'movement.created', data: { tipo: 'ingreso', monto: '1.250,50', cuitOrigen: '20123456786', nombreOrigen: 'Ana', id: 'x' } });
    expect(m).toMatchObject({ direction: 'INBOUND', amountMinor: 125_050, counterpartyCuit: '20123456786', counterpartyName: 'Ana' });
  });

  it('reads an outbound payout with our external id', () => {
    const m = parseMovement({ direction: 'OUTBOUND', amount: -5000, externalID: 'RP-ABC', status: 'DONE' });
    expect(m).toMatchObject({ direction: 'OUTBOUND', amountMinor: 500_000, externalId: 'RP-ABC', status: 'DONE' });
  });
});
