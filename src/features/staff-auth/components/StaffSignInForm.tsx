'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { getStaffSignInMessages } from '@/shared/i18n/get-staff-sign-in-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Input } from '@/shared/ui/Input';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { signInStaff } from '../services/sign-in-staff';
import type { StaffSignInResult } from '../types/staff-sign-in-result';
import { staffSignInSchema } from '../utils/staff-sign-in.schema';
import styles from './StaffSignInForm.module.css';

type StaffSignInFormProps = Readonly<{
  onSignedIn: () => void;
}>;

type ErrorKind = Extract<StaffSignInResult, { status: 'error' }>['kind'];

export function StaffSignInForm({ onSignedIn }: StaffSignInFormProps) {
  const { locale } = usePreferences();
  const messages = getStaffSignInMessages(locale);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  const [pending, setPending] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [errorKind, setErrorKind] = useState<ErrorKind | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (inFlight.current || signedIn) {
      return;
    }

    const input = {
      email: emailRef.current?.value ?? '',
      password: passwordRef.current?.value ?? '',
    };

    const parsed = staffSignInSchema.safeParse(input);

    setErrorKind(null);

    if (!parsed.success) {
      const invalidEmail = parsed.error.issues.some((issue) => issue.path[0] === 'email');
      const invalidPassword = parsed.error.issues.some((issue) => issue.path[0] === 'password');

      setEmailInvalid(invalidEmail);
      setPasswordInvalid(invalidPassword);

      if (invalidEmail) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }

      return;
    }

    setEmailInvalid(false);
    setPasswordInvalid(false);
    inFlight.current = true;
    setPending(true);

    let result: StaffSignInResult;

    try {
      result = await signInStaff(parsed.data);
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
    setShowPassword(false);

    if (result.status === 'signed-in') {
      if (passwordRef.current) {
        passwordRef.current.value = '';
      }

      setSignedIn(true);
      onSignedIn();
      return;
    }

    setErrorKind(result.kind);
  }

  const errorDescriptions: Record<ErrorKind, string> = {
    'invalid-input': messages.invalidInput,
    rejected: messages.rejected,
    'rate-limited': messages.rateLimited,
    unavailable: messages.unavailable,
  };

  return (
    <Card className={styles.card}>
      <div className={styles.introduction}>
        <h1 className={styles.heading}>{messages.heading}</h1>
        <p className={styles.description}>{messages.description}</p>
      </div>

      {signedIn ? (
        <StatusMessage
          title={messages.nextTitle}
          description={messages.nextDescription}
          live="polite"
        />
      ) : (
        <form
          className={styles.form}
          onSubmit={handleSubmit}
          noValidate
          aria-label={messages.heading}
        >
          <Input
            ref={emailRef}
            id="staff-sign-in-email"
            name="email"
            type="email"
            label={messages.email}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            readOnly={pending}
            {...(emailInvalid ? { error: messages.emailError } : {})}
            onChange={() => {
              setEmailInvalid(false);
              setErrorKind(null);
            }}
          />

          <Input
            ref={passwordRef}
            id="staff-sign-in-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            label={messages.password}
            autoComplete="current-password"
            required
            readOnly={pending}
            {...(passwordInvalid ? { error: messages.passwordError } : {})}
            onChange={() => {
              setPasswordInvalid(false);
              setErrorKind(null);
            }}
          />

          <Button
            variant="secondary"
            className={styles.visibility}
            aria-controls="staff-sign-in-password"
            disabled={pending}
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? messages.hidePassword : messages.showPassword}
          </Button>

          {errorKind ? (
            <StatusMessage
              title={messages.errorTitle}
              description={errorDescriptions[errorKind]}
              tone="error"
              live="assertive"
            />
          ) : null}

          <Button type="submit" disabled={pending} className={styles.submit}>
            {pending ? messages.submitting : messages.submit}
          </Button>

          <p role="status" className={styles.progress}>
            {pending ? messages.submitting : ''}
          </p>
        </form>
      )}

      <p className={styles.security}>{messages.security}</p>
    </Card>
  );
}
