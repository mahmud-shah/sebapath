'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { getStaffChallengeMessages } from '@/shared/i18n/get-staff-challenge-messages';
import { getStaffRecoveryMessages } from '@/shared/i18n/get-staff-recovery-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { removeUnfinishedStaffMfa } from '../services/remove-unfinished-staff-mfa';
import type { StaffMfaRecoveryResult } from '../types/staff-mfa-recovery-result';
import type { StaffMfaFactor } from '../types/staff-mfa-state';
import styles from './StaffMfaChallenge.module.css';
import { StaffMfaVerificationForm } from './StaffMfaVerificationForm';

type StaffMfaChallengeProps = Readonly<{
  userId: string;
  factors: readonly StaffMfaFactor[];
  unfinished: boolean;
  onVerified: () => void;
  onCheckState: () => void;
}>;

type RecoveryState =
  Readonly<{ status: 'idle' | 'confirming' | 'pending' }> | StaffMfaRecoveryResult;

export function StaffMfaChallenge(props: StaffMfaChallengeProps) {
  const factorIds = props.factors.map((factor) => factor.id);
  const identity = JSON.stringify([props.userId, props.unfinished, factorIds]);

  return <Challenge key={identity} {...props} />;
}

function Challenge({
  userId,
  factors,
  unfinished,
  onVerified,
  onCheckState,
}: StaffMfaChallengeProps) {
  const { locale } = usePreferences();
  const messages = getStaffChallengeMessages(locale);
  const recoveryMessages = getStaffRecoveryMessages(locale);
  const selectId = useId();

  const [selectedId, setSelectedId] = useState(factors[0]?.id ?? '');
  const [recovery, setRecovery] = useState<RecoveryState>({ status: 'idle' });

  const mounted = useRef(false);
  const inFlight = useRef(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  const selectedFactor = factors.find((factor) => factor.id === selectedId);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (recovery.status !== 'idle') {
      feedbackRef.current?.focus();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      restartRef.current?.focus();
    }
  }, [recovery.status]);

  async function handleRemoval() {
    if (!unfinished || !selectedFactor || recovery.status !== 'confirming' || inFlight.current) {
      return;
    }

    inFlight.current = true;
    setRecovery({ status: 'pending' });

    let result: StaffMfaRecoveryResult;

    try {
      result = await removeUnfinishedStaffMfa({
        userId,
        factorId: selectedFactor.id,
      });
    } catch {
      result = { status: 'error', kind: 'unavailable' };
    }

    if (!mounted.current) {
      return;
    }

    setRecovery(result);

    if (result.status === 'removed') {
      onCheckState();
    }
  }

  if (!selectedFactor) {
    return (
      <div className={styles.container}>
        <StatusMessage
          title={messages.unavailableTitle}
          description={messages.unavailableDescription}
          tone="warning"
          action={
            <Button variant="secondary" onClick={onCheckState}>
              {messages.checkState}
            </Button>
          }
        />
      </div>
    );
  }

  if (recovery.status !== 'idle') {
    const confirming = recovery.status === 'confirming';
    const pending = recovery.status === 'pending';
    const removed = recovery.status === 'removed';

    const errorDescription =
      recovery.status === 'error' && recovery.kind === 'rate-limited'
        ? recoveryMessages.rateLimited
        : recovery.status === 'error' &&
            (recovery.kind === 'state-changed' || recovery.kind === 'invalid-input')
          ? recoveryMessages.stateChanged
          : recoveryMessages.unavailable;

    return (
      <div ref={feedbackRef} tabIndex={-1} className={styles.container}>
        <StatusMessage
          title={
            confirming
              ? recoveryMessages.title
              : pending
                ? recoveryMessages.pendingTitle
                : removed
                  ? recoveryMessages.removedTitle
                  : recoveryMessages.errorTitle
          }
          description={
            confirming
              ? recoveryMessages.description
              : pending
                ? recoveryMessages.pendingDescription
                : removed
                  ? recoveryMessages.removedDescription
                  : errorDescription
          }
          tone={confirming ? 'warning' : removed ? 'success' : pending ? 'info' : 'error'}
          live="polite"
          action={
            confirming ? (
              <div className={styles.stack}>
                <Button onClick={handleRemoval}>{recoveryMessages.confirm}</Button>

                <Button
                  variant="secondary"
                  onClick={() => {
                    restoreFocus.current = true;
                    setRecovery({ status: 'idle' });
                  }}
                >
                  {recoveryMessages.cancel}
                </Button>
              </div>
            ) : pending ? undefined : (
              <Button variant="secondary" onClick={onCheckState}>
                {recoveryMessages.checkState}
              </Button>
            )
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      {unfinished ? (
        <div className={styles.notice}>
          <p>{messages.unfinished}</p>
          <p>{messages.missingSetup}</p>
        </div>
      ) : null}

      {factors.length > 1 ? (
        <div className={styles.field}>
          <label htmlFor={selectId} className={styles.label}>
            {messages.factorLabel}
          </label>

          <select
            id={selectId}
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            className={styles.select}
          >
            {factors.map((factor, index) => (
              <option key={factor.id} value={factor.id}>
                {factor.friendlyName?.trim() || messages.unnamedFactor}
                {' — '}
                {new Intl.NumberFormat(locale).format(index + 1)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <StaffMfaVerificationForm
        key={selectedFactor.id}
        factorId={selectedFactor.id}
        onVerified={onVerified}
      />

      {unfinished ? (
        <Button
          ref={restartRef}
          variant="secondary"
          onClick={() => setRecovery({ status: 'confirming' })}
        >
          {recoveryMessages.restart}
        </Button>
      ) : null}
    </div>
  );
}
