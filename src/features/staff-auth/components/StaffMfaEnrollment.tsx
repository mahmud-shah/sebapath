'use client';

import { useEffect, useRef, useState } from 'react';

import { getStaffEnrollmentMessages } from '@/shared/i18n/get-staff-enrollment-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { enrollStaffMfa } from '../services/enroll-staff-mfa';
import type { StaffMfaEnrollmentResult } from '../types/staff-mfa-enrollment-result';
import styles from './StaffMfaEnrollment.module.css';
import { StaffMfaSetupDetails } from './StaffMfaSetupDetails';
import { StaffMfaVerificationForm } from './StaffMfaVerificationForm';

type StaffMfaEnrollmentProps = Readonly<{
  userId: string;
  onVerified: () => void;
  onCheckState: () => void;
}>;

type EnrollmentState =
  | Readonly<{ status: 'idle' }>
  | Readonly<{ status: 'pending' }>
  | Readonly<{ status: 'verified' }>
  | StaffMfaEnrollmentResult;

export function StaffMfaEnrollment(props: StaffMfaEnrollmentProps) {
  return <Enrollment key={props.userId} {...props} />;
}

function Enrollment({ onVerified, onCheckState }: StaffMfaEnrollmentProps) {
  const { locale } = usePreferences();
  const messages = getStaffEnrollmentMessages(locale);
  const [state, setState] = useState<EnrollmentState>({ status: 'idle' });
  const mounted = useRef(false);
  const started = useRef(false);
  const completed = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  async function startEnrollment() {
    if (started.current) {
      return;
    }

    started.current = true;
    setState({ status: 'pending' });

    let result: StaffMfaEnrollmentResult;

    try {
      result = await enrollStaffMfa();
    } catch {
      result = { status: 'error', kind: 'unavailable' };
    }

    if (mounted.current) {
      setState(result);
    }
  }

  function finishVerification() {
    if (!mounted.current || completed.current) {
      return;
    }

    completed.current = true;
    setState({ status: 'verified' });
    onVerified();
  }

  if (state.status === 'enrollment-created') {
    return (
      <div className={styles.stack}>
        <StaffMfaSetupDetails qrCode={state.qrCode} secret={state.secret} />

        <StaffMfaVerificationForm factorId={state.factorId} onVerified={finishVerification} />
      </div>
    );
  }

  if (state.status === 'verified') {
    return (
      <div className={styles.container}>
        <StatusMessage
          title={messages.verifiedTitle}
          description={messages.verifiedDescription}
          tone="success"
          live="polite"
        />
      </div>
    );
  }

  if (state.status === 'idle' || state.status === 'pending') {
    const pending = state.status === 'pending';

    return (
      <Card className={styles.container}>
        <h1 className={styles.heading}>{messages.heading}</h1>
        <p className={styles.description}>{messages.description}</p>

        <Button onClick={startEnrollment} disabled={pending}>
          {pending ? messages.pending : messages.start}
        </Button>

        <p role="status" className={styles.progress}>
          {pending ? messages.pending : ''}
        </p>
      </Card>
    );
  }

  const description =
    state.status === 'existing-factor'
      ? messages.existing
      : state.status === 'unfinished-enrollment'
        ? messages.unfinished
        : state.kind === 'signed-out'
          ? messages.signedOut
          : state.kind === 'rate-limited'
            ? messages.rateLimited
            : messages.unavailable;

  return (
    <div className={styles.container}>
      <StatusMessage
        title={messages.errorTitle}
        description={description}
        tone={state.status === 'error' ? 'error' : 'info'}
        live="polite"
        action={
          <Button variant="secondary" onClick={onCheckState}>
            {messages.checkState}
          </Button>
        }
      />
    </div>
  );
}
