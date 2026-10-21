import 'server-only';

import { buildPublicTestDetailQuery } from './build-public-test-detail-query';

import type { PublicTestDetail } from '../types/public-test-detail';

export async function getPublicTestDetail(
  hospitalId: string,
  testId: string,
): Promise<PublicTestDetail | null> {
  const { data, error } = await buildPublicTestDetailQuery(hospitalId, testId);

  if (error) {
    throw new Error('TEST_DETAIL_UNAVAILABLE');
  }

  if (data === null || data.hospital === null || data.department === null) {
    return null;
  }

  return {
    ...data,
    aliases: [...data.aliases].sort((first, second) =>
      first.alias_id.localeCompare(second.alias_id),
    ),
    preparations: [...data.preparations].sort(
      (first, second) => first.display_order - second.display_order,
    ),
    checklist_links: [...data.checklist_links].sort((first, second) =>
      first.item_id.localeCompare(second.item_id),
    ),
  };
}
