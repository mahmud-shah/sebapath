'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { appConfig } from '@/shared/config/app';
import { getStaffInviteMessages } from '@/shared/i18n/get-staff-invite-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Input } from '@/shared/ui/Input';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { openStaffInviteLink } from '../services/open-staff-invite-link';
import { sendStaffInviteAcceptance } from '../services/send-staff-invite-acceptance';
import type {
  OpenedStaffInvite,
  StaffInviteAcceptResult,
  StaffInviteOpenResult,
} from '../types/staff-invites';
import { readInviteToken } from '../utils/read-invite-token';
import { staffPasswordSchema } from '../utils/staff-invite.schema';
import styles from './StaffInviteAcceptPage.module.css';

type PageState =
  | Readonly<{ status: 'opening' }>
  | Readonly<{ status: 'opened'; data: OpenedStaffInvite; token: string }>
  | Readonly<{ status: Exclude<StaffInviteOpenResult['status'], 'opened'> }>
  | Readonly<{ status: 'accepted' }>;

type AcceptError = 'accountExists' | 'weakPassword' | 'outcomeUnknown' | 'unavailable';

export function StaffInviteAcceptPage() {
  const { messages } = usePreferences();

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      width="reading"
    >
      <StaffInviteAcceptPanel />
    </PageShell>
  );
}

function StaffInviteAcceptPanel() {
  const { locale } = usePreferences();
  const messages = getStaffInviteMessages(locale).page;
  const token = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<PageState>({ status: 'opening' });

  useEffect(() => {
    token.current ??= readInviteToken(window.location.hash);

    if (window.location.hash !== '') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function open() {
      const value = token.current;
      let result: StaffInviteOpenResult;

      try {
        result = await openStaffInviteLink({ token: value }, controller.signal);
      } catch {
        return;
      }

      setState(
        result.status === 'opened' && value !== null
          ? { status: 'opened', data: result.data, token: value }
          : { status: result.status === 'opened' ? 'invalid' : result.status },
      );
    }

    void open();

    return () => {
      controller.abort();
    };
  }, [attempt]);

  return (
    <Card className={styles.card}>
      <div className={styles.introduction}>
        <h1 className={styles.heading}>{messages.heading}</h1>
        <p className={styles.description}>{messages.description}</p>
      </div>

      {state.status === 'opening' ? (
        <p role="status" className={styles.progress}>
          {messages.opening}
        </p>
      ) : null}

      {state.status === 'invalid' ? (
        <StatusMessage
          title={messages.invalidTitle}
          description={messages.invalidDescription}
          tone="error"
          live="polite"
        />
      ) : null}

      {state.status === 'invite-unavailable' ? (
        <StatusMessage
          title={messages.unavailableTitle}
          description={messages.unavailableDescription}
          tone="warning"
          live="polite"
        />
      ) : null}

      {state.status === 'unavailable' ? (
        <StatusMessage
          title={messages.errorTitle}
          description={messages.unavailable}
          tone="error"
          live="polite"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setState({ status: 'opening' });
                setAttempt((current) => current + 1);
              }}
            >
              {messages.retry}
            </Button>
          }
        />
      ) : null}

      {state.status === 'opened' ? (
        <AcceptForm
          invite={state.data}
          token={state.token}
          onDone={(status) => setState({ status })}
        />
      ) : null}

      {state.status === 'accepted' ? (
        <StatusMessage
          title={messages.doneTitle}
          description={messages.doneDescription}
          tone="success"
          live="polite"
          action={
            <Link className={styles.signIn} href="/staff">
              {messages.signIn}
            </Link>
          }
        />
      ) : null}
    </Card>
  );
}

type AcceptFormProps = Readonly<{
  invite: OpenedStaffInvite;
  token: string;
  onDone: (status: 'accepted' | 'invite-unavailable') => void;
}>;

function AcceptForm({ invite, token, onDone }: AcceptFormProps) {
  const { locale } = usePreferences();
  const messages = getStaffInviteMessages(locale).page;
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [error, setError] = useState<AcceptError | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  const expiresAt = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: appConfig.timezone,
  }).format(new Date(invite.expiresAt));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (inFlight.current) {
      return;
    }

    const password = passwordRef.current?.value ?? '';
    const confirmation = confirmRef.current?.value ?? '';
    const parsed = staffPasswordSchema.safeParse(password);

    setError(null);
    setPasswordInvalid(!parsed.success);
    setMismatch(parsed.success && password !== confirmation);

    if (!parsed.success) {
      passwordRef.current?.focus();
      return;
    }

    if (password !== confirmation) {
      confirmRef.current?.focus();
      return;
    }

    inFlight.current = true;
    setPending(true);

    let result: StaffInviteAcceptResult;

    try {
      result = await sendStaffInviteAcceptance({ token, password });
    } catch {
      result = { status: 'outcome-unknown' };
    }

    inFlight.current = false;

    if (!mounted.current) {
      return;
    }

    setPending(false);

    switch (result.status) {
      case 'accepted':
      case 'invite-unavailable':
        onDone(result.status);
        return;
      case 'invalid':
        setPasswordInvalid(true);
        passwordRef.current?.focus();
        return;
      case 'account-exists':
        setError('accountExists');
        return;
      case 'weak-password':
        setError('weakPassword');
        return;
      case 'outcome-unknown':
        setError('outcomeUnknown');
        return;
      case 'unavailable':
        setError('unavailable');
    }
  }

  return (
    <>
      <dl className={styles.details}>
        <div>
          <dt>{messages.email}</dt>
          <dd>
            <bdi>{invite.email}</bdi>
          </dd>
        </div>
        <div>
          <dt>{messages.hospital}</dt>
          <dd>{locale === 'bn' ? invite.hospitalNameBn : invite.hospitalNameEn}</dd>
        </div>
        <div>
          <dt>{messages.expiresAt}</dt>
          <dd>
            <time dateTime={invite.expiresAt}>{expiresAt}</time>
          </dd>
        </div>
      </dl>

      <form className={styles.form} onSubmit={(event) => void handleSubmit(event)} noValidate>
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={invite.email}
          readOnly
          hidden
        />

        <Input
          ref={passwordRef}
          id="staff-invite-password"
          name="new-password"
          type={showPassword ? 'text' : 'password'}
          label={messages.password}
          hint={messages.passwordHint}
          autoComplete="new-password"
          required
          readOnly={pending}
          {...(passwordInvalid ? { error: messages.passwordError } : {})}
          onChange={() => {
            setPasswordInvalid(false);
            setError(null);
          }}
        />

        <Input
          ref={confirmRef}
          id="staff-invite-password-confirm"
          name="confirm-password"
          type={showPassword ? 'text' : 'password'}
          label={messages.confirmPassword}
          autoComplete="new-password"
          required
          readOnly={pending}
          {...(mismatch ? { error: messages.mismatchError } : {})}
          onChange={() => {
            setMismatch(false);
            setError(null);
          }}
        />

        <Button
          type="button"
          variant="secondary"
          className={styles.visibility}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((current) => !current)}
        >
          {showPassword ? messages.hidePassword : messages.showPassword}
        </Button>

        {error === null ? null : (
          <StatusMessage
            title={messages.errorTitle}
            description={messages[error]}
            tone="error"
            live="assertive"
          />
        )}

        <Button type="submit" className={styles.submit} disabled={pending}>
          {pending ? messages.submitting : messages.submit}
        </Button>
      </form>
    </>
  );
}
