'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
import { getHospitalAdminDirectoryMessages } from '@/shared/i18n/get-hospital-admin-directory-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

import { fetchHospitalAdmins } from '../services/fetch-hospital-admins';
import { sendHospitalAdminChange } from '../services/send-hospital-admin-change';
import { sendStaffUserLookup } from '../services/send-staff-user-lookup';
import type { HospitalAdminChangeResult } from '../types/hospital-admin-change-result';
import type {
  HospitalAdmin,
  HospitalAdminsResult,
  StaffUserLookupResult,
} from '../types/hospital-admin-directory';
import { staffEmailSchema } from '../utils/hospital-admin-directory.schema';
import styles from './StaffHospitalAdminList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  onCheckState: () => void;
}>;

type Messages = ReturnType<typeof getHospitalAdminDirectoryMessages>;

type Feedback = keyof Messages;

type Reload = Readonly<{ attempt: number; revealId: string | null; notice: Feedback | null }>;

type ListState = HospitalAdminsResult | Readonly<{ status: 'loading' }>;

type Pending =
  | Readonly<{ kind: 'change'; admin: HospitalAdmin }>
  | Readonly<{ kind: 'add'; userId: string; email: string }>;

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
]);

export function StaffHospitalAdminList(props: Props) {
  const [reload, setReload] = useState<Reload>({ attempt: 0, revealId: null, notice: null });

  return (
    <AdminListContent
      key={`${props.userId}:${props.hospitalId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      notice={reload.notice}
      onReload={(revealId, notice) =>
        setReload((current) => ({ attempt: current.attempt + 1, revealId, notice }))
      }
    />
  );
}

function AdminListContent({
  userId,
  hospitalId,
  onCheckState,
  revealId,
  notice,
  onReload,
}: Props &
  Readonly<{
    revealId: string | null;
    notice: Feedback | null;
    onReload: (revealId: string | null, notice: Feedback | null) => void;
  }>) {
  const { locale } = usePreferences();
  const messages = getHospitalAdminDirectoryMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const working = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(notice);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(false);
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: HospitalAdminsResult;

      try {
        result = await fetchHospitalAdmins(userId, { hospitalId }, controller.signal);
      } catch {
        result = { status: 'unavailable' };
      }

      if (active && !controller.signal.aborted) {
        setState(result);
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, hospitalId]);

  useEffect(() => {
    if (pending !== null) {
      confirmButton.current?.focus();
    }
  }, [pending]);

  const admins = state.status === 'resolved' ? state.data.admins : [];

  function adminName(admin: HospitalAdmin) {
    return admin.email ?? messages.noEmail;
  }

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (working.current || pending !== null) {
      return;
    }

    const parsed = staffEmailSchema.safeParse(email);

    if (!parsed.success) {
      setEmailError(true);
      setFeedback('invalidEmail');
      return;
    }

    setEmailError(false);
    setFeedback('finding');
    working.current = true;
    setBusy(true);

    let result: StaffUserLookupResult;

    try {
      result = await sendStaffUserLookup({ email: parsed.data });
    } catch {
      result = { status: 'unavailable' };
    }

    if (!mounted.current) {
      return;
    }

    working.current = false;
    setBusy(false);

    if (result.status !== 'resolved') {
      if (accessStatuses.has(result.status)) {
        onCheckState();
      }

      setEmailError(result.status === 'invalid');
      setFeedback(
        result.status === 'invalid'
          ? 'invalidEmail'
          : result.status === 'unavailable'
            ? 'lookupUnavailable'
            : result.status,
      );
      return;
    }

    const found = result.data.user_id;

    if (found === null) {
      setFeedback('noAccount');
      return;
    }

    const existing = admins.find((admin) => admin.user_id === found);

    if (existing) {
      setFeedback(existing.is_active ? 'alreadyActive' : 'alreadyInactive');
      return;
    }

    setFeedback(null);
    setPending({ kind: 'add', userId: found, email: result.data.email });
  }

  async function confirm() {
    if (pending === null || working.current) {
      return;
    }

    const change =
      pending.kind === 'add'
        ? { userId: pending.userId, isActive: true, expectedRevision: null }
        : {
            userId: pending.admin.user_id,
            isActive: !pending.admin.is_active,
            expectedRevision: pending.admin.revision,
          };

    working.current = true;
    setBusy(true);
    setFeedback('saving');

    let result: HospitalAdminChangeResult;

    try {
      result = await sendHospitalAdminChange({ hospitalId, ...change });
    } catch {
      result = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    working.current = false;
    setBusy(false);
    setPending(null);

    switch (result.status) {
      case 'saved':
        onReload(change.userId, 'saved');
        return;
      case 'conflict':
      case 'membership-not-found':
        onReload(change.userId, 'conflict');
        return;
      case 'outcome-unknown':
        onReload(change.userId, 'outcome-unknown');
        return;
      case 'user-not-eligible':
      case 'hospital-not-found':
        setFeedback(result.status);
        return;
      case 'invalid':
      case 'unavailable':
        setFeedback('saveUnavailable');
        return;
      default:
        onCheckState();
        setFeedback(result.status);
    }
  }

  function cancel() {
    setPending(null);
    setFeedback(null);
  }

  function confirmation(question: string, subject: string) {
    return (
      <div className={styles.confirmation}>
        <p className={styles.question}>{question}</p>
        <p className={styles.subject}>
          <bdi>{subject}</bdi>
        </p>
        <div className={styles.actions}>
          <Button ref={confirmButton} disabled={busy} onClick={() => void confirm()}>
            {messages.confirm}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={cancel}>
            {messages.cancel}
          </Button>
        </div>
      </div>
    );
  }

  const status =
    state.status === 'loading'
      ? messages.loading
      : state.status === 'resolved'
        ? feedback === null
          ? admins.length === 0
            ? messages.empty
            : ''
          : messages[feedback]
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

      <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {status}
      </p>

      {admins.length > 0 ? (
        <ul className={styles.list}>
          {admins.map((admin) => (
            <li key={admin.user_id} className={styles.admin}>
              <p className={styles.email}>
                <bdi>{adminName(admin)}</bdi>
              </p>

              <span className={styles.label}>
                {admin.is_active ? messages.active : messages.inactive}
              </span>

              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  ref={revealTarget(admin.user_id)}
                  disabled={busy || pending !== null}
                  aria-label={`${admin.is_active ? messages.revoke : messages.restore}: ${adminName(admin)}`}
                  onClick={() => {
                    setFeedback(null);
                    setPending({ kind: 'change', admin });
                  }}
                >
                  {admin.is_active ? messages.revoke : messages.restore}
                </Button>
              </div>

              {pending?.kind === 'change' && pending.admin.user_id === admin.user_id
                ? confirmation(
                    admin.is_active ? messages.confirmRevoke : messages.confirmRestore,
                    adminName(admin),
                  )
                : null}
            </li>
          ))}
        </ul>
      ) : null}

      {state.status === 'resolved' ? (
        <form className={styles.form} onSubmit={(event) => void lookup(event)} noValidate>
          <h5 className={styles.subheading}>{messages.addHeading}</h5>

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
            disabled={busy || pending !== null}
            autoComplete="off"
            spellCheck={false}
            {...(emailError ? { error: messages.invalidEmail } : {})}
          />

          <div className={styles.actions}>
            <Button type="submit" disabled={busy || pending !== null}>
              {messages.find}
            </Button>
          </div>

          {pending?.kind === 'add' ? confirmation(messages.confirmAdd, pending.email) : null}
        </form>
      ) : null}

      {state.status === 'unavailable' || state.status === 'invalid' ? (
        <Button variant="secondary" onClick={() => onReload(null, null)}>
          {messages.retry}
        </Button>
      ) : null}

      {state.status !== 'loading' && accessStatuses.has(state.status) ? (
        <Button variant="secondary" onClick={onCheckState}>
          {messages.checkAccess}
        </Button>
      ) : null}

      {state.status === 'hospital-not-found' ? (
        <Button variant="secondary" onClick={() => onReload(null, null)}>
          {messages.reload}
        </Button>
      ) : null}
    </section>
  );
}
