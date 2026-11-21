'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { getSuperAdminManagementMessages } from '@/shared/i18n/get-super-admin-management-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

import { fetchSuperAdminMembership } from '../services/fetch-super-admin-membership';
import { sendSuperAdminChange } from '../services/send-super-admin-change';
import type { SuperAdminMembership } from '../types/super-admin-membership-result';
import { superAdminMembershipQuerySchema } from '../utils/super-admin-membership.schema';

type Notice =
  | 'invalid'
  | 'saved'
  | 'conflict'
  | 'unknown'
  | 'membershipMissing'
  | 'userMissing'
  | 'lastSuperAdmin'
  | 'unavailable';

type State =
  | { step: 'idle'; notice?: Notice }
  | { step: 'checking' | 'saving' }
  | { step: 'review' | 'confirm'; data: SuperAdminMembership };

type Props = Readonly<{ userId: string; onCheckState: () => void }>;

export function SuperAdminManagement({ userId: currentUserId, onCheckState }: Props) {
  const { locale } = usePreferences();
  const m = getSuperAdminManagementMessages(locale);

  const [userId, setUserId] = useState('');
  const [state, setState] = useState<State>({ step: 'idle' });
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []);

  function edit(value: string) {
    if (state.step === 'saving') return;

    request.current?.abort();
    request.current = null;
    setState({ step: 'idle' });
    setUserId(value);
  }

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;

    const parsed = superAdminMembershipQuerySchema.safeParse({ userId: userId.trim() });

    if (!parsed.success) {
      setState({ step: 'idle', notice: 'invalid' });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setState({ step: 'checking' });

    try {
      const result = await fetchSuperAdminMembership(parsed.data, controller.signal);
      if (request.current !== controller) return;

      switch (result.status) {
        case 'resolved':
          setState({ step: 'review', data: result.data });
          break;
        case 'signed-out':
        case 'mfa-required':
        case 'account-unavailable':
        case 'forbidden':
          setState({ step: 'idle' });
          onCheckState();
          break;
        default:
          setState({
            step: 'idle',
            notice: result.status === 'invalid' ? 'invalid' : 'unavailable',
          });
      }
    } catch {
      if (request.current === controller) setState({ step: 'idle', notice: 'unavailable' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  async function save() {
    if (state.step !== 'confirm' || request.current) return;

    const { data } = state;
    const isActive = !data.membership?.is_active;
    const controller = new AbortController();
    request.current = controller;
    setState({ step: 'saving' });

    try {
      const result = await sendSuperAdminChange(
        {
          userId: data.user_id,
          isActive,
          expectedRevision: data.membership?.revision ?? null,
        },
        controller.signal,
      );

      if (request.current !== controller) return;

      switch (result.status) {
        case 'saved':
          setState({ step: 'idle', notice: 'saved' });
          if (!isActive && data.user_id === currentUserId.toLowerCase()) onCheckState();
          break;
        case 'signed-out':
        case 'mfa-required':
        case 'account-unavailable':
        case 'forbidden':
          setState({ step: 'idle' });
          onCheckState();
          break;
        case 'outcome-unknown':
          setState({ step: 'idle', notice: 'unknown' });
          break;
        case 'membership-not-found':
          setState({ step: 'idle', notice: 'membershipMissing' });
          break;
        case 'user-not-found':
          setState({ step: 'idle', notice: 'userMissing' });
          break;
        case 'last-super-admin':
          setState({ step: 'idle', notice: 'lastSuperAdmin' });
          break;
        default:
          setState({ step: 'idle', notice: result.status });
      }
    } catch {
      if (request.current === controller) setState({ step: 'idle', notice: 'unknown' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const inspected = state.step === 'review' || state.step === 'confirm' ? state.data : null;
  const revoking = inspected?.membership?.is_active === true;
  const busy = state.step === 'checking' || state.step === 'saving';

  return (
    <section aria-labelledby="super-admin-management-heading">
      <h2 id="super-admin-management-heading">{m.heading}</h2>

      <form onSubmit={lookup}>
        <Input
          id="managed-super-admin-user-id"
          label={m.user}
          value={userId}
          onChange={(event) => edit(event.target.value)}
          disabled={state.step === 'saving'}
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" disabled={busy}>
          {m.lookup}
        </Button>
      </form>

      <p role="status" aria-live="polite">
        {state.step === 'checking' && m.checking}
        {state.step === 'saving' && m.saving}
        {state.step === 'idle' && state.notice && m[state.notice]}
        {inspected && (inspected.membership === null ? m.absent : revoking ? m.active : m.inactive)}
      </p>

      {state.step === 'review' && (
        <Button onClick={() => setState({ step: 'confirm', data: state.data })}>
          {revoking ? m.revoke : m.grant}
        </Button>
      )}

      {state.step === 'confirm' && (
        <div>
          <p>{m.review}</p>
          {revoking && state.data.user_id === currentUserId.toLowerCase() && <p>{m.self}</p>}
          <dl style={{ overflowWrap: 'anywhere' }}>
            <dt>{m.user}</dt>
            <dd>{state.data.user_id}</dd>
          </dl>
          <Button onClick={save}>{revoking ? m.confirmRevoke : m.confirmGrant}</Button>
          <Button
            variant="secondary"
            onClick={() => setState({ step: 'review', data: state.data })}
          >
            {m.cancel}
          </Button>
        </div>
      )}
    </section>
  );
}
