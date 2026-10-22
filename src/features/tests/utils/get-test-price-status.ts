import type { PublicTestDetail } from '../types/public-test-detail';
import type { TestPriceStatus } from '../types/test-price-status';

type TestPriceInput = Pick<
  PublicTestDetail,
  'cost_type' | 'cost_amount' | 'price_source' | 'price_verified_at'
>;

export function getTestPriceStatus(test: TestPriceInput, isDemo: boolean): TestPriceStatus {
  if (isDemo) {
    return { status: 'demo' };
  }

  const amount = test.cost_amount;
  const costType = test.cost_type;

  if (
    amount === null ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    (costType !== 'free' && costType !== 'subsidized' && costType !== 'paid') ||
    (costType === 'free' && amount !== 0) ||
    (costType === 'paid' && amount === 0)
  ) {
    return { status: 'unknown' };
  }

  const source = test.price_source?.trim();
  const verifiedAt = test.price_verified_at;

  if (!source || !verifiedAt || !Number.isFinite(Date.parse(verifiedAt))) {
    return {
      status: 'unverified',
      amount,
    };
  }

  return {
    status: 'verified',
    amount,
    source,
    verifiedAt,
  };
}
