'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { sendStaffDeletion } from '../services/send-staff-deletion';
import type {
  StaffDeletionKind,
  StaffDeletionResult,
  StaffDeletionUsageKey,
} from '../types/staff-deletion';
import styles from './StaffDeleteControl.module.css';

type Props = Readonly<{
  kind: StaffDeletionKind;
  hospitalId: string;
  recordId: string;
  expectedRevision: number;
  disabled: boolean;
  onActiveChange: (active: boolean) => void;
  onDeleted: () => void;
  onReload: () => void;
  onCheckState: () => void;
}>;

type ShownResult = Exclude<StaffDeletionResult, Readonly<{ status: 'deleted' }>>;

const usageOrder: readonly StaffDeletionUsageKey[] = [
  'departments',
  'rooms',
  'tests',
  'checklistItems',
  'notices',
  'brokerReports',
  'admins',
  'invites',
];

const accessStatuses = new Set<StaffDeletionResult['status']>([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
]);

const blockingStatuses = new Set<StaffDeletionResult['status']>([
  ...accessStatuses,
  'invalid',
  'not-found',
  'conflict',
  'outcome-unknown',
]);

export function StaffDeleteControl({
  kind,
  hospitalId,
  recordId,
  expectedRevision,
  disabled,
  onActiveChange,
  onDeleted,
  onReload,
  onCheckState,
}: Props) {
  const { locale } = usePreferences();
  const messages = getStaffDeletionMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<'idle' | 'confirming' | 'deleting'>('idle');
  const [result, setResult] = useState<ShownResult | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (phase === 'confirming') {
      cancelButton.current?.focus();
    }
  }, [phase]);

  const blocked = result !== null && blockingStatuses.has(result.status);

  function open() {
    if (disabled || blocked || phase !== 'idle') {
      return;
    }

    setResult(null);
    setPhase('confirming');
    onActiveChange(true);
  }

  function cancel() {
    if (phase !== 'confirming') {
      return;
    }

    setPhase('idle');
    onActiveChange(false);
  }

  async function confirm() {
    if (phase !== 'confirming' || submitting.current) {
      return;
    }

    submitting.current = true;
    setPhase('deleting');

    let outcome: StaffDeletionResult;

    try {
      outcome = await sendStaffDeletion(kind, { hospitalId, recordId, expectedRevision });
    } catch {
      outcome = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    submitting.current = false;

    if (outcome.status === 'deleted') {
      onDeleted();
      return;
    }

    setPhase('idle');
    setResult(outcome);
    onActiveChange(blockingStatuses.has(outcome.status));
  }

  const number = new Intl.NumberFormat(locale);
  const usage =
    result?.status === 'in-use'
      ? usageOrder.flatMap((key) => {
          const count = result.usage[key] ?? 0;

          return count > 0 ? [{ key, count }] : [];
        })
      : [];

  return (
    <div className={styles.control}>
      {phase === 'idle' && !blocked ? (
        <Button variant="secondary" disabled={disabled} onClick={open}>
          {messages.delete}
        </Button>
      ) : null}

      {phase !== 'idle' ? (
        <div className={styles.confirmation} role="group" aria-labelledby={`${id}-question`}>
          <p id={`${id}-question`} className={styles.question}>
            {messages.question[kind]}
          </p>

          <div className={styles.actions}>
            <Button disabled={phase === 'deleting'} onClick={() => void confirm()}>
              {messages.confirm}
            </Button>
            <Button
              ref={cancelButton}
              variant="secondary"
              disabled={phase === 'deleting'}
              onClick={cancel}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      <div role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {phase === 'deleting' ? <p>{messages.deleting}</p> : null}

        {phase !== 'deleting' && result?.status === 'in-use' ? (
          <>
            <p>{messages.inUse[kind]}</p>
            <ul className={styles.usage}>
              {usage.map(({ key, count }) => (
                <li key={key}>
                  {messages.usage[key]}: {number.format(count)}
                </li>
              ))}
            </ul>
            <p>{messages.inUseHint}</p>
            {result.usage.brokerReports ? <p>{messages.reportsHint}</p> : null}
          </>
        ) : null}

        {phase !== 'deleting' && result !== null && result.status !== 'in-use' ? (
          <p>{messages[result.status]}</p>
        ) : null}
      </div>

      {blocked ? (
        accessStatuses.has(result.status) ? (
          <Button variant="secondary" onClick={onCheckState}>
            {messages.checkAccess}
          </Button>
        ) : (
          <Button variant="secondary" onClick={onReload}>
            {messages.reload}
          </Button>
        )
      ) : null}
    </div>
  );
}
