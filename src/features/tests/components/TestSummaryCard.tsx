import type { Locale } from '@/shared/i18n/types';
import { Card } from '@/shared/ui/Card';

import type { PublicTestSummary } from '../types/public-test-summary';
import styles from './TestSummaryCard.module.css';

type TestSummaryCardProps = Readonly<{
  test: PublicTestSummary;
  locale: Locale;
}>;

export function TestSummaryCard({ test, locale }: TestSummaryCardProps) {
  const primaryName = locale === 'bn' ? test.name_bn : test.name_en;
  const secondaryName = locale === 'bn' ? test.name_en : test.name_bn;
  const secondaryLocale = locale === 'bn' ? 'en' : 'bn';

  return (
    <Card className={styles.card}>
      <h2 lang={locale} className={styles.name}>
        {primaryName}
      </h2>

      <p lang={secondaryLocale} className={styles.secondaryName}>
        {secondaryName}
      </p>
    </Card>
  );
}
