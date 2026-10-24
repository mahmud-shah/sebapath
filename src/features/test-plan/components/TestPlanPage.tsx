'use client';

import Link from 'next/link';
import { useCallback, useRef } from 'react';

import { navigationConfig } from '@/shared/config/navigation';
import { usePublicResource } from '@/shared/hooks/use-public-resource';
import { getPlanPageMessages } from '@/shared/i18n/get-plan-page-messages';
import type { Locale } from '@/shared/i18n/types';
import { getTestDetailHref } from '@/shared/lib/navigation/get-test-detail-href';
import { getTestDirectoryHref } from '@/shared/lib/navigation/get-test-directory-href';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { useTestPlan } from '../hooks/use-test-plan';
import { fetchPlanTest } from '../services/fetch-plan-test';
import styles from './TestPlanPage.module.css';
import { PlanChecklist } from './PlanChecklist';
import { PlanLocations } from './PlanLocations';
import { PlanShareControls } from './PlanShareControls';
import { SharedPlanImport } from './SharedPlanImport';

type PlanTestItemProps = Readonly<{
  hospitalId: string;
  testId: string;
  position: number;
  locale: Locale;
  onRemove: (testId: string) => void;
}>;

function PlanTestItem({ hospitalId, testId, position, locale, onRemove }: PlanTestItemProps) {
  const messages = getPlanPageMessages(locale);
  const load = useCallback(
    (signal: AbortSignal) => fetchPlanTest(hospitalId, testId, signal),
    [hospitalId, testId],
  );

  const { state, reload } = usePublicResource(`${hospitalId}:${testId}`, load);

  const fallbackName = `${messages.item} ${new Intl.NumberFormat(locale).format(position)}`;
  const primaryName =
    state.status === 'success'
      ? locale === 'bn'
        ? state.data.name_bn
        : state.data.name_en
      : fallbackName;

  return (
    <Card>
      <h2 className={styles.name} lang={locale}>
        {primaryName}
      </h2>

      {state.status === 'success' ? (
        <p className={styles.secondary} lang={locale === 'bn' ? 'en' : 'bn'}>
          {locale === 'bn' ? state.data.name_en : state.data.name_bn}
        </p>
      ) : null}

      {state.status === 'loading' ? <p role="status">{messages.loading}</p> : null}

      {state.status === 'error' ? (
        <div role="status">
          <p>{messages.unavailable}</p>
          <p>{messages.unavailableDescription}</p>
        </div>
      ) : null}

      <div className={styles.actions}>
        {state.status === 'success' ? (
          <Link
            href={getTestDetailHref(hospitalId, testId)}
            prefetch={false}
            className={styles.link}
          >
            {messages.details}
          </Link>
        ) : null}

        {state.status === 'error' ? (
          <Button variant="secondary" onClick={reload}>
            {messages.retry}
          </Button>
        ) : null}

        <Button
          variant="secondary"
          onClick={() => onRemove(testId)}
          aria-label={`${messages.remove}: ${primaryName}`}
        >
          {messages.remove}
        </Button>
      </div>
    </Card>
  );
}

export function TestPlanPage() {
  const { state, dispatch } = useTestPlan();
  const { locale, messages } = usePreferences();
  const planMessages = getPlanPageMessages(locale);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hospitalId = state.hospitalId;

  function removeTest(testId: string) {
    if (hospitalId === null) {
      return;
    }

    dispatch({ type: 'remove', hospitalId, testId });
    headingRef.current?.focus();
  }

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
        {planMessages.title}
      </h1>

      <p className={styles.description}>{planMessages.description}</p>
      <p className={styles.notice}>{planMessages.temporary}</p>

      <SharedPlanImport locale={locale} onFinished={() => headingRef.current?.focus()} />

      {hospitalId !== null && state.testIds.length > 0 ? (
        <>
          <Link href={getTestDirectoryHref(hospitalId)} prefetch={false} className={styles.link}>
            {planMessages.directory}
          </Link>

          <PlanShareControls locale={locale} />

          <PlanChecklist hospitalId={hospitalId} testIds={state.testIds} locale={locale} />
          <PlanLocations hospitalId={hospitalId} testIds={state.testIds} locale={locale} />

          <ul className={styles.list}>
            {state.testIds.map((testId, index) => (
              <li key={testId} className={styles.item}>
                <PlanTestItem
                  hospitalId={hospitalId}
                  testId={testId}
                  position={index + 1}
                  locale={locale}
                  onRemove={removeTest}
                />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <StatusMessage
            title={planMessages.emptyTitle}
            description={planMessages.emptyDescription}
          />

          <Link href={navigationConfig.homeHref} prefetch={false} className={styles.link}>
            {planMessages.home}
          </Link>
        </>
      )}
    </PageShell>
  );
}
