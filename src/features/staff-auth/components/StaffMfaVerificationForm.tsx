'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { getStaffMfaMessages } from '@/shared/i18n/get-staff-mfa-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Input } from '@/shared/ui/Input';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { verifyStaffMfa } from '../services/verify-staff-mfa';
import type { StaffMfaVerificationResult } from '../types/staff-mfa-verification-result';
import { staffMfaVerificationSchema } from '../utils/staff-mfa-verification.schema';
import styles from './StaffMfaVerificationForm.module.css';

type StaffMfaVerificationFormProps = Readonly<{
  factorId: string;
  onVerified: () => void;
}>;

type ErrorKind = Extract<StaffMfaVerificationResult, { status: 'error' }>['kind'];

export function StaffMfaVerificationForm(props: StaffMfaVerificationFormProps) {
  return <VerificationForm key={props.factorId} {...props} />;
}

function VerificationForm({ factorId, onVerified }: StaffMfaVerificationFormProps) {
  const { locale } = usePreferences();
  const messages = getStaffMfaMessages(locale);
  const codeRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  const [pending, setPending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [errorKind, setErrorKind] = useState<ErrorKind | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (inFlight.current || verified) {
      return;
    }

    setErrorKind(null);

    const parsed = staffMfaVerificationSchema.safeParse({
      factorId,
      code: codeRef.current?.value ?? '',
    });

    if (!parsed.success) {
      const codeInvalid = parsed.error.issues.some((issue) => issue.path[0] === 'code');

      setInvalid(codeInvalid);

      if (codeInvalid) {
        codeRef.current?.focus();
      } else {
        setErrorKind('unavailable');
      }

      return;
    }

    setInvalid(false);
    inFlight.current = true;
    setPending(true);

    let result: StaffMfaVerificationResult;

    try {
      result = await verifyStaffMfa(parsed.data);
    } catch {
      result = {
        status: 'error',
        kind: 'unavailable',
      };
    }

    inFlight.current = false;

    if (!mounted.current) {
      return;
    }

    setPending(false);

    if (codeRef.current) {
      codeRef.current.value = '';
    }

    if (result.status === 'verified') {
      setVerified(true);
      onVerified();
      return;
    }

    setErrorKind(result.kind);
    codeRef.current?.focus();
  }

  const descriptions: Record<ErrorKind, string> = {
    'invalid-input': messages.invalid,
    rejected: messages.rejected,
    'rate-limited': messages.rateLimited,
    unavailable: messages.unavailable,
  };

  return (
    <Card className={styles.card}>
      <h1 className={styles.heading}>{messages.heading}</h1>
      <p className={styles.description}>{messages.description}</p>

      {verified ? (
        <StatusMessage
          title={messages.verifiedTitle}
          description={messages.verifiedDescription}
          live="polite"
        />
      ) : (
        <form
          className={styles.form}
          aria-label={messages.heading}
          onSubmit={handleSubmit}
          noValidate
        >
          <Input
            ref={codeRef}
            id="staff-mfa-code"
            name="code"
            label={messages.code}
            hint={messages.hint}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            required
            readOnly={pending}
            {...(invalid ? { error: messages.invalid } : {})}
            onChange={() => {
              setInvalid(false);
              setErrorKind(null);
            }}
          />

          {errorKind ? (
            <StatusMessage
              title={messages.errorTitle}
              description={descriptions[errorKind]}
              tone="error"
              live="assertive"
            />
          ) : null}

          <Button type="submit" disabled={pending}>
            {pending ? messages.submitting : messages.submit}
          </Button>

          <p role="status" className={styles.progress}>
            {pending ? messages.submitting : ''}
          </p>
        </form>
      )}
    </Card>
  );
}
