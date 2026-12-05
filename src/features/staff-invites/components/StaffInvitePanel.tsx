'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { appConfig } from '@/shared/config/app';
import { getStaffInviteMessages } from '@/shared/i18n/get-staff-invite-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

import { fetchStaffInvites } from '../services/fetch-staff-invites';
import { sendStaffInvite } from '../services/send-staff-invite';
import { sendStaffInviteRevoke } from '../services/send-staff-invite-revoke';
import type {
  CreatedStaffInviteLink,
  PendingStaffInvite,
  StaffInviteLinkResult,
  StaffInviteRevokeResult,
  StaffInvitesResult,
} from '../types/staff-invites';
import { staffEmailSchema } from '../utils/staff-invite.schema';
import styles from './StaffInvitePanel.module.css';

type Props = Readonly<{
  hospitalId: string;
  onCheckState: () => void;
}>;

type Messages = ReturnType<typeof getStaffInviteMessages>['panel'];

type Feedback = keyof Messages;

type ListState = StaffInvitesResult | Readonly<{ status: 'loading' }>;

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
]);

function createFeedback(status: Exclude<StaffInviteLinkResult['status'], 'created'>): Feedback {
  switch (status) {
    case 'invalid':
      return 'invalidEmail';
    case 'account-exists':
      return 'accountExists';
    case 'conflict':
      return 'conflict';
    case 'outcome-unknown':
      return 'createUnknown';
    case 'unavailable':
      return 'createUnavailable';
    default:
      return status;
  }
}

function revokeFeedback(status: Exclude<StaffInviteRevokeResult['status'], 'revoked'>): Feedback {
  switch (status) {
    case 'invite-not-found':
      return 'inviteNotFound';
    case 'outcome-unknown':
    case 'invalid':
    case 'unavailable':
      return 'revokeUnknown';
    default:
      return status;
  }
}

export function StaffInvitePanel({ hospitalId, onCheckState }: Props) {
  const { locale } = usePreferences();
  const messages = getStaffInviteMessages(locale).panel;
  const id = useId();
  const mounted = useRef(false);
  const working = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [created, setCreated] = useState<CreatedStaffInviteLink | null>(null);
  const [copy, setCopy] = useState<'copied' | 'copyFailed' | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<PendingStaffInvite | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      let result: StaffInvitesResult;

      try {
        result = await fetchStaffInvites({ hospitalId }, controller.signal);
      } catch {
        return;
      }

      setState(result);
    }

    void load();

    return () => {
      controller.abort();
    };
  }, [hospitalId, attempt]);

  useEffect(() => {
    if (pendingRevoke !== null) {
      confirmButton.current?.focus();
    }
  }, [pendingRevoke]);

  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: appConfig.timezone,
  });

  function reload() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (working.current) {
      return;
    }

    const parsed = staffEmailSchema.safeParse(email);

    if (!parsed.success) {
      setEmailError(true);
      setFeedback('invalidEmail');
      return;
    }

    working.current = true;
    setBusy(true);
    setEmailError(false);
    setCreated(null);
    setCopy(null);
    setFeedback('creating');

    let result: StaffInviteLinkResult;

    try {
      result = await sendStaffInvite({ hospitalId, email: parsed.data });
    } catch {
      result = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    working.current = false;
    setBusy(false);

    if (result.status === 'created') {
      setCreated(result.data);
      setEmail('');
      setFeedback(null);
      reload();
      return;
    }

    if (accessStatuses.has(result.status)) {
      onCheckState();
    }

    setEmailError(result.status === 'invalid');
    setFeedback(createFeedback(result.status));

    if (result.status === 'outcome-unknown' || result.status === 'conflict') {
      reload();
    }
  }

  async function copyLink() {
    if (created === null) {
      return;
    }

    try {
      await navigator.clipboard.writeText(created.inviteUrl);
      setCopy('copied');
    } catch {
      setCopy('copyFailed');
      linkInput.current?.focus();
      linkInput.current?.select();
    }
  }

  async function revoke() {
    if (pendingRevoke === null || working.current) {
      return;
    }

    working.current = true;
    setBusy(true);
    setFeedback('revoking');

    let result: StaffInviteRevokeResult;

    try {
      result = await sendStaffInviteRevoke({ hospitalId, inviteId: pendingRevoke.invite_id });
    } catch {
      result = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    working.current = false;
    setBusy(false);
    setPendingRevoke(null);

    if (result.status === 'revoked') {
      setFeedback('revoked');
      reload();
      return;
    }

    if (accessStatuses.has(result.status)) {
      onCheckState();
    }

    setFeedback(revokeFeedback(result.status));
    reload();
  }

  const invites = state.status === 'resolved' ? state.data : [];

  const listStatus =
    state.status === 'loading'
      ? messages.loading
      : state.status === 'resolved'
        ? invites.length === 0
          ? messages.noPending
          : ''
        : messages[state.status === 'invalid' ? 'unavailable' : state.status];

  return (
    <section
      className={styles.section}
      aria-labelledby={`${id}-heading`}
      aria-busy={state.status === 'loading' || busy}
    >
      <h4 id={`${id}-heading`} className={styles.heading}>
        {messages.heading}
      </h4>

      <p className={styles.hint}>{messages.description}</p>

      <form className={styles.form} onSubmit={(event) => void create(event)} noValidate>
        <Input
          id={`${id}-email`}
          label={messages.email}
          hint={messages.emailHint}
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(false);
          }}
          disabled={busy}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          {...(emailError ? { error: messages.invalidEmail } : {})}
        />

        <div className={styles.actions}>
          <Button type="submit" disabled={busy}>
            {messages.create}
          </Button>
        </div>
      </form>

      <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {feedback === null ? '' : messages[feedback]}
      </p>

      {created === null ? null : (
        <div className={styles.created}>
          <h5 className={styles.subheading}>{messages.linkHeading}</h5>

          <p className={styles.warning}>{messages.linkWarning}</p>

          <p className={styles.detail}>
            {messages.linkFor} <bdi>{created.email}</bdi>
          </p>

          <p className={styles.detail}>
            {messages.expiresAt}{' '}
            <time dateTime={created.expiresAt}>
              {dateFormat.format(new Date(created.expiresAt))}
            </time>
          </p>

          <Input
            ref={linkInput}
            id={`${id}-link`}
            label={messages.linkLabel}
            value={created.inviteUrl}
            readOnly
            dir="ltr"
            spellCheck={false}
            onFocus={(event) => event.target.select()}
          />

          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => void copyLink()}>
              {messages.copy}
            </Button>

            <span role="status" aria-live="polite" className={styles.copyStatus}>
              {copy === null ? '' : messages[copy]}
            </span>
          </div>
        </div>
      )}

      <h5 className={styles.subheading}>{messages.pendingHeading}</h5>

      <p className={styles.listStatus}>{listStatus}</p>

      {invites.length > 0 ? (
        <ul className={styles.list}>
          {invites.map((invite) => (
            <li key={invite.invite_id} className={styles.invite}>
              <p className={styles.email}>
                <bdi>{invite.email}</bdi>
              </p>

              <p className={styles.detail}>
                {invite.expired ? (
                  <span className={styles.label}>{messages.expired}</span>
                ) : (
                  <>
                    {messages.expiresAt}{' '}
                    <time dateTime={invite.expires_at}>
                      {dateFormat.format(new Date(invite.expires_at))}
                    </time>
                  </>
                )}
              </p>

              {pendingRevoke?.invite_id === invite.invite_id ? (
                <div className={styles.confirmation}>
                  <p className={styles.question}>{messages.confirmRevoke}</p>
                  <div className={styles.actions}>
                    <Button ref={confirmButton} disabled={busy} onClick={() => void revoke()}>
                      {messages.confirm}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setPendingRevoke(null)}
                    >
                      {messages.cancel}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    disabled={busy || pendingRevoke !== null}
                    aria-label={`${messages.revoke}: ${invite.email}`}
                    onClick={() => {
                      setFeedback(null);
                      setPendingRevoke(invite);
                    }}
                  >
                    {messages.revoke}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {state.status === 'unavailable' || state.status === 'invalid' ? (
        <Button variant="secondary" onClick={reload}>
          {messages.retry}
        </Button>
      ) : null}

      {state.status !== 'loading' && accessStatuses.has(state.status) ? (
        <Button variant="secondary" onClick={onCheckState}>
          {messages.checkAccess}
        </Button>
      ) : null}
    </section>
  );
}
