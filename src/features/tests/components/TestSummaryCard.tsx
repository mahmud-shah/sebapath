'use client';

import Link from 'next/link';
import { useId } from 'react';

import { useTestPlan } from '@/features/test-plan/hooks/use-test-plan';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { getTestPlanMessages } from '@/shared/i18n/get-test-plan-messages';
import type { Locale } from '@/shared/i18n/types';
import { getTestDetailHref } from '@/shared/lib/navigation/get-test-detail-href';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

import type { PublicTestSummary } from '../types/public-test-summary';
import styles from './TestSummaryCard.module.css';

type TestSummaryCardProps = Readonly<{
  test: PublicTestSummary;
  locale: Locale;
}>;

export function TestSummaryCard({ test, locale }: TestSummaryCardProps) {
  const { state, dispatch } = useTestPlan();
  const nameId = useId();
  const actionId = useId();

  const primaryName = locale === 'bn' ? test.name_bn : test.name_en;
  const secondaryName = locale === 'bn' ? test.name_en : test.name_bn;
  const secondaryLocale = locale === 'bn' ? 'en' : 'bn';
  const messages = getTestDetailMessages(locale);
  const planMessages = getTestPlanMessages(locale);

  const selected = state.hospitalId === test.hospital_id && state.testIds.includes(test.test_id);

  const differentHospital = state.hospitalId !== null && state.hospitalId !== test.hospital_id;

  function toggleSelection() {
    dispatch({
      type: selected ? 'remove' : 'add',
      hospitalId: test.hospital_id,
      testId: test.test_id,
    });
  }

  return (
    <Card className={styles.card} data-selected={selected}>
      <Link
        href={getTestDetailHref(test.hospital_id, test.test_id)}
        prefetch={false}
        className={styles.link}
      >
        <h2 id={nameId} lang={locale} className={styles.name}>
          {primaryName}
        </h2>

        <p lang={secondaryLocale} className={styles.secondaryName}>
          {secondaryName}
        </p>

        <span className={styles.action}>
          {messages.openDetails}
          <span aria-hidden="true">→</span>
        </span>
      </Link>

      <div className={styles.selection}>
        <Button
          variant={selected ? 'secondary' : 'primary'}
          disabled={differentHospital}
          onClick={toggleSelection}
          aria-labelledby={`${actionId} ${nameId}`}
          className={styles.selectionButton}
        >
          <span id={actionId}>{selected ? planMessages.remove : planMessages.add}</span>
        </Button>
      </div>
    </Card>
  );
}
