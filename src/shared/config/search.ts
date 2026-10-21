export const searchConfig = {
  maxQueryLength: 80,
  banglaDigits: '০১২৩৪৫৬৭৮৯',
  minFuzzyTokenLength: 3,
  singleEditMaxTokenLength: 5,
  shortTokenMaxEdits: 1,
  longTokenMaxEdits: 2,
  maxTotalEdits: 2,
  indexPageSize: 200,
  maxIndexedTests: 2_000,
  resultLimit: 20,
  scores: {
    exact: 100,
    compact: 95,
    prefix: 80,
    substring: 70,
    fuzzy: 60,
  },
} as const;
