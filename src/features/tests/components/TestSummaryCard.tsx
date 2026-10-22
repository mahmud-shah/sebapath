import Link from 'next/link';

import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import type { Locale } from '@/shared/i18n/types';
import { getTestDetailHref } from '@/shared/lib/navigation/get-test-detail-href';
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
  const messages = getTestDetailMessages(locale);

  return (
    <Link
      href={getTestDetailHref(test.hospital_id, test.test_id)}
      prefetch={false}
      className={styles.link}
    >
      <Card className={styles.card}>
        <h2 lang={locale} className={styles.name}>
          {primaryName}
        </h2>

        <p lang={secondaryLocale} className={styles.secondaryName}>
          {secondaryName}
        </p>

        <span className={styles.action}>
          {messages.openDetails}
          <span aria-hidden="true">→</span>
        </span>
      </Card>
    </Link>
  );
}
