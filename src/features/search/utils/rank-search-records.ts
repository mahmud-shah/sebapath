import { scoreSearchText } from './score-search-text';

import type { SearchIndexRecord } from '../types/search-index-record';
import type { SearchMatch } from '../types/search-match';

export function rankSearchRecords(
  records: readonly SearchIndexRecord[],
  query: string,
): SearchMatch[] {
  const matches: SearchMatch[] = [];

  for (const record of records) {
    const { aliases, department, room, ...test } = record;

    if (department === null) {
      continue;
    }

    const terms = [
      test.name_bn,
      test.name_en,
      test.slug,
      ...aliases.map((entry) => entry.alias),
      department.name_bn,
      department.name_en,
    ];

    if (room !== null) {
      terms.push(
        room.name_bn,
        room.name_en,
        room.building_name_bn,
        room.building_name_en,
        room.floor_label_bn,
        room.floor_label_en,
        room.room_number,
      );
    }

    let score = 0;

    for (const term of terms) {
      score = Math.max(score, scoreSearchText(query, term));
    }

    if (score > 0) {
      matches.push({
        ...test,
        score,
      });
    }
  }

  return matches.sort(
    (first, second) => second.score - first.score || first.test_id.localeCompare(second.test_id),
  );
}
