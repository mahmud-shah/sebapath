'use client';

import { useEffect, useId, useState } from 'react';

import { StaffChecklistItemList } from '@/features/staff-checklist-items/components/StaffChecklistItemList';
import { StaffDepartmentList } from '@/features/staff-departments/components/StaffDepartmentList';
import { StaffNoticeList } from '@/features/staff-notices/components/StaffNoticeList';
import { StaffRoomList } from '@/features/staff-rooms/components/StaffRoomList';
import { StaffTestList } from '@/features/staff-tests/components/StaffTestList';
import { getStaffHospitalsMessages } from '@/shared/i18n/get-staff-hospitals-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Tabs } from '@/shared/ui/Tabs';

import { fetchStaffHospitals } from '../services/fetch-staff-hospitals';
import type { StaffHospitalsResult } from '../types/staff-hospitals-result';
import styles from './StaffHospitalList.module.css';

type Props = Readonly<{
  userId: string;
  onCheckState: () => void;
}>;

type ListState = StaffHospitalsResult | Readonly<{ status: 'loading' }>;

export function StaffHospitalList(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <StaffHospitalListContent
      key={`${props.userId}:${attempt}`}
      {...props}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function StaffHospitalListContent({
  userId,
  onCheckState,
  onRetry,
}: Props & Readonly<{ onRetry: () => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffHospitalsMessages(locale);
  const headingId = useId();
  const managementPanelId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState('departments');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffHospitalsResult;

      try {
        result = await fetchStaffHospitals(userId, controller.signal);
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

  const pending = state.status === 'loading';
  const hospitals = state.status === 'resolved' ? state.data.hospitals : [];
  const needsAccessCheck =
    state.status === 'signed-out' ||
    state.status === 'mfa-required' ||
    state.status === 'account-unavailable' ||
    state.status === 'forbidden';

  const feedback =
    state.status === 'resolved'
      ? hospitals.length === 0
        ? messages.empty
        : ''
      : messages[state.status];

  return (
    <section className={styles.section} aria-labelledby={headingId} aria-busy={pending}>
      <h2 id={headingId} className={styles.heading}>
        {messages.heading}
      </h2>

      <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {feedback}
      </p>

      {hospitals.length > 0 ? (
        <ul className={styles.list}>
          {hospitals.map((hospital) => (
            <li key={hospital.hospital_id} className={styles.hospital}>
              <h3 lang={locale} className={styles.name}>
                {locale === 'bn' ? hospital.name_bn : hospital.name_en}
              </h3>

              <p lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                {locale === 'bn' ? hospital.name_en : hospital.name_bn}
              </p>

              <div className={styles.labels}>
                <span className={styles.label}>
                  {hospital.is_active ? messages.active : messages.inactive}
                </span>

                {hospital.is_demo ? <span className={styles.label}>{messages.demo}</span> : null}
              </div>

              {hospital.is_demo ? (
                <p className={styles.demoDescription}>{messages.demoDescription}</p>
              ) : null}
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  aria-expanded={selectedHospitalId === hospital.hospital_id}
                  aria-controls={
                    selectedHospitalId === hospital.hospital_id ? managementPanelId : undefined
                  }
                  aria-label={`${
                    selectedHospitalId === hospital.hospital_id ? messages.close : messages.manage
                  }: ${locale === 'bn' ? hospital.name_bn : hospital.name_en}`}
                  onClick={() => {
                    setSelectedSection('departments');
                    setSelectedHospitalId((current) =>
                      current === hospital.hospital_id ? null : hospital.hospital_id,
                    );
                  }}
                >
                  {selectedHospitalId === hospital.hospital_id ? messages.close : messages.manage}
                </Button>
              </div>

              {selectedHospitalId === hospital.hospital_id ? (
                <div id={managementPanelId}>
                  <Tabs
                    label={messages.sections}
                    selectedId={selectedSection}
                    onSelect={setSelectedSection}
                    tabs={[
                      {
                        id: 'departments',
                        label: messages.departmentsTab,
                        content: (
                          <StaffDepartmentList
                            userId={userId}
                            hospitalId={hospital.hospital_id}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                      {
                        id: 'rooms',
                        label: messages.roomsTab,
                        content: (
                          <StaffRoomList
                            userId={userId}
                            hospitalId={hospital.hospital_id}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                      {
                        id: 'tests',
                        label: messages.testsTab,
                        content: (
                          <StaffTestList
                            userId={userId}
                            hospitalId={hospital.hospital_id}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                      {
                        id: 'checklist-items',
                        label: messages.checklistItemsTab,
                        content: (
                          <StaffChecklistItemList
                            userId={userId}
                            hospitalId={hospital.hospital_id}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                      {
                        id: 'notices',
                        label: messages.noticesTab,
                        content: (
                          <StaffNoticeList
                            userId={userId}
                            hospitalId={hospital.hospital_id}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                    ]}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {state.status === 'unavailable' ? (
        <Button variant="secondary" onClick={onRetry}>
          {messages.retry}
        </Button>
      ) : null}

      {needsAccessCheck ? (
        <Button variant="secondary" onClick={onCheckState}>
          {messages.checkAccess}
        </Button>
      ) : null}
    </section>
  );
}
