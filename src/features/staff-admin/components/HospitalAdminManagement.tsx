'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { getHospitalAdminManagementMessages } from '@/shared/i18n/get-hospital-admin-management-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

import { fetchHospitalAdminMembership } from '../services/fetch-hospital-admin-membership';
import { sendHospitalAdminChange } from '../services/send-hospital-admin-change';
import type { HospitalAdminMembership } from '../types/hospital-admin-membership-result';
import { hospitalAdminMembershipQuerySchema } from '../utils/hospital-admin-membership.schema';

type Notice =
  | 'invalid'
  | 'saved'
  | 'conflict'
  | 'unknown'
  | 'hospitalMissing'
  | 'membershipMissing'
  | 'ineligible'
  | 'unavailable';

type State =
  | { step: 'idle'; notice?: Notice }
  | { step: 'checking' | 'saving' }
  | { step: 'review' | 'confirm'; data: HospitalAdminMembership };

type Props = Readonly<{ onCheckState: () => void }>;

export function HospitalAdminManagement({ onCheckState }: Props) {
  const { locale } = usePreferences();
  const m = getHospitalAdminManagementMessages(locale);

  const [hospitalId, setHospitalId] = useState('');
  const [userId, setUserId] = useState('');
  const [state, setState] = useState<State>({ step: 'idle' });
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []);

  function edit(field: 'hospital' | 'user', value: string) {
    if (state.step === 'saving') return;

    request.current?.abort();
    request.current = null;
    setState({ step: 'idle' });

    if (field === 'hospital') setHospitalId(value);
    else setUserId(value);
  }

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;

    const parsed = hospitalAdminMembershipQuerySchema.safeParse({
      hospitalId: hospitalId.trim(),
      userId: userId.trim(),
    });

    if (!parsed.success) {
      setState({ step: 'idle', notice: 'invalid' });
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setState({ step: 'checking' });

    try {
      const result = await fetchHospitalAdminMembership(parsed.data, controller.signal);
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
            notice:
              result.status === 'hospital-not-found'
                ? 'hospitalMissing'
                : result.status === 'invalid'
                  ? 'invalid'
                  : 'unavailable',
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
    const controller = new AbortController();
    request.current = controller;
    setState({ step: 'saving' });

    try {
      const result = await sendHospitalAdminChange(
        {
          hospitalId: data.hospital_id,
          userId: data.user_id,
          isActive: !data.membership?.is_active,
          expectedRevision: data.membership?.revision ?? null,
        },
        controller.signal,
      );

      if (request.current !== controller) return;

      switch (result.status) {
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
        case 'hospital-not-found':
          setState({ step: 'idle', notice: 'hospitalMissing' });
          break;
        case 'membership-not-found':
          setState({ step: 'idle', notice: 'membershipMissing' });
          break;
        case 'user-not-eligible':
          setState({ step: 'idle', notice: 'ineligible' });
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
    <section aria-labelledby="hospital-admin-management-heading">
      <h2 id="hospital-admin-management-heading">{m.heading}</h2>

      <form onSubmit={lookup}>
        <Input
          id="managed-hospital-id"
          label={m.hospital}
          value={hospitalId}
          onChange={(event) => edit('hospital', event.target.value)}
          disabled={state.step === 'saving'}
          autoComplete="off"
          spellCheck={false}
        />
        <Input
          id="managed-user-id"
          label={m.user}
          value={userId}
          onChange={(event) => edit('user', event.target.value)}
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
          <dl style={{ overflowWrap: 'anywhere' }}>
            <dt>{m.hospital}</dt>
            <dd>{state.data.hospital_id}</dd>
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
