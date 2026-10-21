import { searchConfig } from '@/shared/config/search';

import { boundedEditDistance } from './bounded-edit-distance';
import { normalizeSearchText } from './normalize-search-text';

export function scoreSearchText(query: string, candidate: string): number {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedCandidate = normalizeSearchText(candidate);

  if (!normalizedQuery || !normalizedCandidate) {
    return 0;
  }

  if (normalizedQuery === normalizedCandidate) {
    return searchConfig.scores.exact;
  }

  const compactQuery = normalizedQuery.replaceAll(' ', '');
  const compactCandidate = normalizedCandidate.replaceAll(' ', '');

  if (compactQuery === compactCandidate) {
    return searchConfig.scores.compact;
  }

  const queryTokens = normalizedQuery.split(' ');
  const candidateTokens = normalizedCandidate.split(' ');

  if (/^\p{N}+$/u.test(normalizedQuery)) {
    return candidateTokens.includes(normalizedQuery) ? searchConfig.scores.prefix : 0;
  }

  const hasTokenPrefixes = queryTokens.every((queryToken) =>
    candidateTokens.some((candidateToken) =>
      /\p{N}/u.test(queryToken)
        ? candidateToken === queryToken
        : candidateToken.startsWith(queryToken),
    ),
  );

  if (hasTokenPrefixes) {
    return searchConfig.scores.prefix;
  }

  if (
    !/\p{N}/u.test(normalizedQuery) &&
    Array.from(compactQuery).length >= searchConfig.minFuzzyTokenLength &&
    compactCandidate.includes(compactQuery)
  ) {
    return searchConfig.scores.substring;
  }

  let totalEdits = 0;

  for (const queryToken of queryTokens) {
    const tokenLength = Array.from(queryToken).length;
    const containsDigits = /\p{N}/u.test(queryToken);

    const maxEdits =
      containsDigits || tokenLength < searchConfig.minFuzzyTokenLength
        ? 0
        : tokenLength <= searchConfig.singleEditMaxTokenLength
          ? searchConfig.shortTokenMaxEdits
          : searchConfig.longTokenMaxEdits;

    let bestDistance = maxEdits + 1;

    for (const candidateToken of candidateTokens) {
      const isPrefix = !containsDigits && candidateToken.startsWith(queryToken);

      const distance =
        candidateToken === queryToken || isPrefix
          ? 0
          : boundedEditDistance(queryToken, candidateToken, maxEdits);

      bestDistance = Math.min(bestDistance, distance);

      if (bestDistance === 0) {
        break;
      }
    }

    if (bestDistance > maxEdits) {
      return 0;
    }

    totalEdits += bestDistance;

    if (totalEdits > searchConfig.maxTotalEdits) {
      return 0;
    }
  }

  return searchConfig.scores.fuzzy - totalEdits;
}
