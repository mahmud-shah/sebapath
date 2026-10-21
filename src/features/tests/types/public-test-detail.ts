import type { QueryData } from '@supabase/supabase-js';

import type { buildPublicTestDetailQuery } from '../services/build-public-test-detail-query';

export type PublicTestDetail = QueryData<ReturnType<typeof buildPublicTestDetailQuery>>;
