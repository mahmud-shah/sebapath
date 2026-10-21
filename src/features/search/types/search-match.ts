import type { PublicTestSummary } from '@/features/tests/types/public-test-summary';

export type SearchMatch = PublicTestSummary & {
  score: number;
};
