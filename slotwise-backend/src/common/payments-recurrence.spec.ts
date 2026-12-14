import {
  PaymentStatus,
  RecurrenceFrequency,
  chargeAmountCents,
  expandRecurrenceStarts,
} from '@pkg/shared-types';

describe('chargeAmountCents', () => {
  it('returns not_required for free services', () => {
    expect(chargeAmountCents({ priceCents: 0, depositCents: null })).toEqual({
      amountCents: 0,
      paymentStatus: PaymentStatus.NOT_REQUIRED,
    });
  });

  it('charges full price when no deposit', () => {
    expect(chargeAmountCents({ priceCents: 10000, depositCents: null })).toEqual({
      amountCents: 10000,
      paymentStatus: PaymentStatus.PAID,
    });
  });

  it('charges deposit only when collectDepositOnly is true', () => {
    expect(
      chargeAmountCents({
        priceCents: 10000,
        depositCents: 2500,
        collectDepositOnly: true,
      }),
    ).toEqual({
      amountCents: 2500,
      paymentStatus: PaymentStatus.DEPOSIT_PAID,
    });
  });

  it('charges full price when deposit is set but collectDepositOnly is false', () => {
    expect(
      chargeAmountCents({
        priceCents: 10000,
        depositCents: 2500,
        collectDepositOnly: false,
      }),
    ).toEqual({
      amountCents: 10000,
      paymentStatus: PaymentStatus.PAID,
    });
  });
});

describe('expandRecurrenceStarts', () => {
  it('returns only the first start for NONE', () => {
    const first = new Date('2026-08-10T10:00:00.000Z');
    expect(expandRecurrenceStarts(first, { frequency: RecurrenceFrequency.NONE, count: 4 })).toEqual([
      first,
    ]);
  });

  it('expands weekly occurrences', () => {
    const first = new Date('2026-08-10T10:00:00.000Z');
    const starts = expandRecurrenceStarts(first, {
      frequency: RecurrenceFrequency.WEEKLY,
      count: 3,
    });
    expect(starts).toHaveLength(3);
    expect(starts[1]!.toISOString()).toBe('2026-08-17T10:00:00.000Z');
    expect(starts[2]!.toISOString()).toBe('2026-08-24T10:00:00.000Z');
  });
});
