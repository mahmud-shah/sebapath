import type { SearchMatch } from './search-match';

export type SearchResults = Readonly<{
  data: SearchMatch[];
  meta: Readonly<{
    limit: number;
    has_more: boolean;
  }>;
}>;
