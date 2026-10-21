import type { PublicTestSummary } from './public-test-summary';

export type TestDirectoryPage = {
  data: PublicTestSummary[];
  pagination: {
    page: number;
    page_size: number;
    has_more: boolean;
  };
};
