import type { QueryData } from '@supabase/supabase-js';

import type { buildSearchIndexQuery } from '../services/build-search-index-query';

export type SearchIndexRecord = QueryData<ReturnType<typeof buildSearchIndexQuery>>[number];
