import { describe, expect, it } from 'vitest';

import { getTestPriceStatus } from './get-test-price-status';

type PriceInput = Parameters<typeof getTestPriceStatus>[0];

const verifiedPrice: PriceInput = {
  cost_type: 'paid',
  cost_amount: 100,
  price_source: 'Synthetic test source',
  price_verified_at: '2026-10-21T10:00:00+06:00',
};

describe('getTestPriceStatus', () => {
  it('never labels a demo price as verified', () => {
    expect(getTestPriceStatus(verifiedPrice, true)).toEqual({
      status: 'demo',
    });
  });

  it('does not treat an unknown amount as free', () => {
    expect(
      getTestPriceStatus(
        {
          ...verifiedPrice,
          cost_amount: null,
        },
        false,
      ),
    ).toEqual({
      status: 'unknown',
    });
  });

  it('accepts a verified free test with an explicit zero amount', () => {
    expect(
      getTestPriceStatus(
        {
          ...verifiedPrice,
          cost_type: 'free',
          cost_amount: 0,
        },
        false,
      ),
    ).toEqual({
      status: 'verified',
      amount: 0,
      source: verifiedPrice.price_source,
      verifiedAt: verifiedPrice.price_verified_at,
    });
  });

  it('accepts a subsidized price', () => {
    expect(
      getTestPriceStatus(
        {
          ...verifiedPrice,
          cost_type: 'subsidized',
          cost_amount: 50,
        },
        false,
      ),
    ).toMatchObject({
      status: 'verified',
      amount: 50,
    });
  });

  it('trims the source', () => {
    expect(
      getTestPriceStatus(
        {
          ...verifiedPrice,
          price_source: '  Synthetic test source  ',
        },
        false,
      ),
    ).toMatchObject({
      status: 'verified',
      source: 'Synthetic test source',
    });
  });

  it.each([
    { cost_amount: -1 },
    { cost_amount: Number.NaN },
    { cost_amount: Number.POSITIVE_INFINITY },
    { cost_type: null },
    { cost_type: 'unsupported' },
    { cost_type: 'free', cost_amount: 100 },
    { cost_type: 'paid', cost_amount: 0 },
  ])('rejects inconsistent price information: %j', (changes) => {
    expect(
      getTestPriceStatus(
        {
          ...verifiedPrice,
          ...changes,
        },
        false,
      ),
    ).toEqual({
      status: 'unknown',
    });
  });

  it.each([
    { price_source: null },
    { price_source: '   ' },
    { price_verified_at: null },
    { price_verified_at: 'invalid-date' },
  ])('keeps incomplete verification unverified: %j', (changes) => {
    expect(
      getTestPriceStatus(
        {
          ...verifiedPrice,
          ...changes,
        },
        false,
      ),
    ).toEqual({
      status: 'unverified',
      amount: 100,
    });
  });
});
