'use client';

import { useCallback, useId, useMemo } from 'react';

import { usePublicResource } from '@/shared/hooks/use-public-resource';
import { getPlanImportMessages } from '@/shared/i18n/get-plan-import-messages';
import type { Locale } from '@/shared/i18n/types';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

import { clearPlanFragment, usePlanFragment } from '../hooks/use-plan-fragment';
import { useTestPlan } from '../hooks/use-test-plan';
import { loadSharedPlanPreview } from '../services/load-shared-plan-preview';
import { decodeSharedPlanFragment } from '../utils/shared-plan-fragment';
import type { SharedPlan } from '../utils/shared-plan.schema';
import styles from './SharedPlanImport.module.css';

type SharedPlanImportProps = Readonly<{
  locale: Locale;
  onFinished: () => void;
}>;

type PreviewProps = SharedPlanImportProps &
  Readonly<{
    fragment: string;
    plan: SharedPlan;
  }>;

function SharedPlanPreview({ locale, fragment, plan, onFinished }: PreviewProps) {
  const messages = getPlanImportMessages(locale);
  const { dispatch } = useTestPlan();
  const headingId = useId();
  const replacementId = useId();

  const load = useCallback((signal: AbortSignal) => loadSharedPlanPreview(plan, signal), [plan]);

  const { state, reload } = usePublicResource(fragment, load);

  function dismiss() {
    if (clearPlanFragment(fragment)) {
      onFinished();
    }
  }

  function confirm() {
    if (state.status !== 'success') {
      return;
    }

    // An older preview must never replace a newly opened shared plan.
    if (!clearPlanFragment(fragment)) {
      return;
    }

    dispatch({
      type: 'replace',
      plan: state.data.plan,
    });

    onFinished();
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <Card>
        <h2 id={headingId} className={styles.heading}>
          {messages.title}
        </h2>

        <p className={styles.description}>{messages.description}</p>

        {state.status === 'loading' ? <p role="status">{messages.loading}</p> : null}

        {state.status === 'error' ? (
          <p role="status" className={styles.notice}>
            {messages.unavailable}
          </p>
        ) : null}

        {state.status === 'success' ? (
          <>
            <ol className={styles.list}>
              {state.data.tests.map((test) => (
                <li key={test.test_id} className={styles.item}>
                  <p lang={locale} className={styles.name}>
                    {locale === 'bn' ? test.name_bn : test.name_en}
                  </p>

                  <p lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                    {locale === 'bn' ? test.name_en : test.name_bn}
                  </p>
                </li>
              ))}
            </ol>

            <p id={replacementId} className={styles.notice}>
              {messages.replacement}
            </p>

            <p className={styles.description}>{messages.temporary}</p>
          </>
        ) : null}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={dismiss}>
            {messages.cancel}
          </Button>

          {state.status === 'error' ? (
            <Button variant="secondary" onClick={reload}>
              {messages.retry}
            </Button>
          ) : null}

          {state.status === 'success' ? (
            <Button onClick={confirm} aria-describedby={replacementId}>
              {messages.confirm}
            </Button>
          ) : null}
        </div>
      </Card>
    </section>
  );
}

export function SharedPlanImport({ locale, onFinished }: SharedPlanImportProps) {
  const fragment = usePlanFragment();
  const messages = getPlanImportMessages(locale);
  const headingId = useId();

  const decoded = useMemo(() => decodeSharedPlanFragment(fragment), [fragment]);

  if (decoded.status === 'none') {
    return null;
  }

  if (decoded.status === 'invalid') {
    return (
      <section className={styles.section} aria-labelledby={headingId}>
        <Card>
          <h2 id={headingId} className={styles.heading}>
            {messages.title}
          </h2>

          <p role="status" className={styles.notice}>
            {messages.invalid}
          </p>

          <Button
            variant="secondary"
            onClick={() => {
              if (clearPlanFragment(fragment)) {
                onFinished();
              }
            }}
          >
            {messages.cancel}
          </Button>
        </Card>
      </section>
    );
  }

  return (
    <SharedPlanPreview
      key={fragment}
      locale={locale}
      fragment={fragment}
      plan={decoded.plan}
      onFinished={onFinished}
    />
  );
}
