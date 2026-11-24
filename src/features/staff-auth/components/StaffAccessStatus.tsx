'use client';

import { useEffect, useState } from 'react';
import { HospitalAdminManagement } from '@/features/staff-admin/components/HospitalAdminManagement';
import { SuperAdminManagement } from '@/features/staff-admin/components/SuperAdminManagement';
import { StaffHospitalList } from '@/features/staff-hospitals/components/StaffHospitalList';

import { getStaffAccessMessages } from '@/shared/i18n/get-staff-access-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

import { fetchStaffAccess } from '../services/fetch-staff-access';
import type { StaffAccessResult } from '../types/staff-access-result';
import styles from './StaffAuthPage.module.css';

type StaffAccessStatusProps = Readonly<{
  userId: string;
  onCheckState: () => void;
}>;

type AccessState = StaffAccessResult | Readonly<{ status: 'loading' }>;

export function StaffAccessStatus(props: StaffAccessStatusProps) {
  return <StaffAccessStatusContent key={props.userId} {...props} />;
}

function StaffAccessStatusContent({ userId, onCheckState }: StaffAccessStatusProps) {
  const { locale } = usePreferences();
  const messages = getStaffAccessMessages(locale);
  const [state, setState] = useState<AccessState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffAccessResult;

      try {
        result = await fetchStaffAccess(userId, controller.signal);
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
  }, [userId]);

  let title: string;
  let description: string;
  let hospitalCount: number | undefined;

  switch (state.status) {
    case 'loading':
      title = messages.loadingTitle;
      description = messages.loadingDescription;
      break;

    case 'signed-out':
      title = messages.sessionTitle;
      description = messages.sessionDescription;
      break;

    case 'mfa-required':
      title = messages.mfaTitle;
      description = messages.mfaDescription;
      break;

    case 'account-unavailable':
      title = messages.accountTitle;
      description = messages.accountDescription;
      break;

    case 'unavailable':
      title = messages.unavailableTitle;
      description = messages.unavailableDescription;
      break;

    case 'resolved':
      switch (state.access.role) {
        case 'none':
          title = messages.noneTitle;
          description = messages.noneDescription;
          break;

        case 'hospital-admin':
          title = messages.hospitalTitle;
          description = messages.hospitalDescription;
          hospitalCount = state.access.hospital_ids.length;
          break;

        case 'super-admin':
          title = messages.superTitle;
          description = messages.superDescription;
          break;
      }
      break;
  }

  const pending = state.status === 'loading';

  return (
    <Card className={styles.feedback} aria-busy={pending}>
      <div role="status" aria-live="polite" aria-atomic="true">
        <h1 className={styles.heading}>{title}</h1>
        <p className={styles.description}>{description}</p>

        {hospitalCount !== undefined ? (
          <p className={styles.description}>
            {messages.hospitalCount} {new Intl.NumberFormat(locale).format(hospitalCount)}
          </p>
        ) : null}
      </div>

      {!pending ? (
        <Button variant="secondary" onClick={onCheckState}>
          {messages.checkAgain}
        </Button>
      ) : null}

      {state.status === 'resolved' &&
      (state.access.role === 'hospital-admin' || state.access.role === 'super-admin') ? (
        <StaffHospitalList
          userId={userId}
          canEditHospitals={state.access.role === 'super-admin'}
          onCheckState={onCheckState}
        />
      ) : null}
      {state.status === 'resolved' && state.access.role === 'super-admin' ? (
        <>
          <HospitalAdminManagement onCheckState={onCheckState} />
          <SuperAdminManagement userId={userId} onCheckState={onCheckState} />
        </>
      ) : null}
    </Card>
  );
}
