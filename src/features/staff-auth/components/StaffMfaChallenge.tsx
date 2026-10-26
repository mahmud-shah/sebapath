'use client';

import { useId, useState } from 'react';

import { getStaffChallengeMessages } from '@/shared/i18n/get-staff-challenge-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { StatusMessage } from '@/shared/ui/StatusMessage';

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

export function StaffMfaChallenge(props: StaffMfaChallengeProps) {
  const factorIds = props.factors.map((factor) => factor.id);
  const identity = JSON.stringify([props.userId, props.unfinished, factorIds]);

  return <Challenge key={identity} {...props} />;
}

function Challenge({ factors, unfinished, onVerified, onCheckState }: StaffMfaChallengeProps) {
  const { locale } = usePreferences();
  const messages = getStaffChallengeMessages(locale);
  const selectId = useId();
  const [selectedId, setSelectedId] = useState(factors[0]?.id ?? '');

  const selectedFactor = factors.find((factor) => factor.id === selectedId);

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
    </div>
  );
}
