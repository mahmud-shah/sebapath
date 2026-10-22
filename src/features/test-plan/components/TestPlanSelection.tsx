'use client';

import { useId, useRef, useState } from 'react';

import { getTestPlanMessages } from '@/shared/i18n/get-test-plan-messages';
import type { Locale } from '@/shared/i18n/types';
import { Button } from '@/shared/ui/Button';

import { useTestPlan } from '../hooks/use-test-plan';
import styles from './TestPlanSelection.module.css';
import Link from 'next/link';

import { navigationConfig } from '@/shared/config/navigation';
import { getPlanPageMessages } from '@/shared/i18n/get-plan-page-messages';

type TestPlanSelectionProps = Readonly<{
  hospitalId: string;
  testId?: string;
  locale: Locale;
}>;

export function TestPlanSelection({ hospitalId, testId, locale }: TestPlanSelectionProps) {
  const { state, dispatch } = useTestPlan();
  const pageMessages = getPlanPageMessages(locale);
  const messages = getTestPlanMessages(locale);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const controlsRef = useRef<HTMLDivElement>(null);
  const conflictId = useId();
  const confirmationId = useId();

  const differentHospital = state.hospitalId !== null && state.hospitalId !== hospitalId;

  const selected =
    testId !== undefined && state.hospitalId === hospitalId && state.testIds.includes(testId);

  const count = new Intl.NumberFormat(locale).format(state.testIds.length);

  function toggleSelection() {
    if (testId === undefined) {
      return;
    }

    dispatch({
      type: selected ? 'remove' : 'add',
      hospitalId,
      testId,
    });
  }

  function finishConfirmation(clear: boolean) {
    setConfirmingClear(false);

    if (clear) {
      dispatch({ type: 'clear' });
    }

    controlsRef.current?.focus();
  }

  return (
    <div className={styles.selection} ref={controlsRef} tabIndex={-1}>
      <p className={styles.count} role="status" aria-live="polite" aria-atomic="true">
        {messages.selectedCount} {count}
      </p>

      <div className={styles.actions}>
        {state.testIds.length > 0 ? (
          <Link href={navigationConfig.planHref} prefetch={false} className={styles.planLink}>
            {pageMessages.viewPlan}
          </Link>
        ) : null}

        {testId !== undefined ? (
          <Button
            onClick={toggleSelection}
            disabled={differentHospital}
            variant={selected ? 'secondary' : 'primary'}
            {...(differentHospital ? { 'aria-describedby': conflictId } : {})}
          >
            {selected ? messages.remove : messages.add}
          </Button>
        ) : null}

        {state.testIds.length > 0 && !confirmingClear ? (
          <Button variant="secondary" onClick={() => setConfirmingClear(true)}>
            {messages.clear}
          </Button>
        ) : null}
      </div>

      {differentHospital ? (
        <p id={conflictId} className={styles.notice}>
          {messages.otherHospital}
        </p>
      ) : null}

      {confirmingClear && state.testIds.length > 0 ? (
        <div role="group" aria-labelledby={confirmationId} className={styles.confirmation}>
          <p id={confirmationId} className={styles.confirmationText} role="status">
            {messages.confirmClear}
          </p>

          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => finishConfirmation(false)}>
              {messages.cancel}
            </Button>

            <Button onClick={() => finishConfirmation(true)}>{messages.confirm}</Button>
          </div>
        </div>
      ) : null}

      <p className={styles.notice}>{messages.temporaryNotice}</p>
    </div>
  );
}
