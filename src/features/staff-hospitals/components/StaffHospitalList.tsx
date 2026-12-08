'use client';

import { useEffect, useId, useState } from 'react';

import { StaffHospitalAdminList } from '@/features/staff-admin/components/StaffHospitalAdminList';
import { StaffInvitePanel } from '@/features/staff-invites/components/StaffInvitePanel';
import { StaffChecklistItemList } from '@/features/staff-checklist-items/components/StaffChecklistItemList';
import { StaffDepartmentList } from '@/features/staff-departments/components/StaffDepartmentList';
import { StaffNoticeList } from '@/features/staff-notices/components/StaffNoticeList';
import { StaffReportList } from '@/features/staff-reports/components/StaffReportList';
import { StaffRoomList } from '@/features/staff-rooms/components/StaffRoomList';
import { StaffTestList } from '@/features/staff-tests/components/StaffTestList';
import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
import { getStaffHospitalEditorMessages } from '@/shared/i18n/get-staff-hospital-editor-messages';
import { getStaffHospitalsMessages } from '@/shared/i18n/get-staff-hospitals-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Tabs } from '@/shared/ui/Tabs';

import { fetchStaffHospitals } from '../services/fetch-staff-hospitals';
import type { StaffHospitalsResult } from '../types/staff-hospitals-result';
import { StaffHospitalEditor } from './StaffHospitalEditor';
import styles from './StaffHospitalList.module.css';

type Props = Readonly<{
  userId: string;
  canEditHospitals: boolean;
  onCheckState: () => void;
}>;

type ListState = StaffHospitalsResult | Readonly<{ status: 'loading' }>;

export function StaffHospitalList(props: Props) {
  const [reload, setReload] = useState<Readonly<{ attempt: number; revealId: string | null }>>({
    attempt: 0,
    revealId: null,
  });

  return (
    <StaffHospitalListContent
      key={`${props.userId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      onReload={(revealId) => setReload((current) => ({ attempt: current.attempt + 1, revealId }))}
    />
  );
}

function StaffHospitalListContent({
  userId,
  canEditHospitals,
  onCheckState,
  revealId,
  onReload,
}: Props & Readonly<{ revealId: string | null; onReload: (revealId: string | null) => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffHospitalsMessages(locale);
  const editorMessages = getStaffHospitalEditorMessages(locale);
  const headingId = useId();
  const managementPanelId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState('departments');
  const [editing, setEditing] = useState<string | null | undefined>(undefined);
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');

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

      {canEditHospitals && editing === undefined && state.status === 'resolved' ? (
        <Button variant="secondary" onClick={() => setEditing(null)}>
          {editorMessages.create}
        </Button>
      ) : null}

      {canEditHospitals && editing !== undefined && state.status === 'resolved' ? (
        <StaffHospitalEditor
          userId={userId}
          canDelete={canEditHospitals}
          hospitalId={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onReload}
          onCheckState={onCheckState}
        />
      ) : null}

      {editing === undefined && hospitals.length > 0 ? (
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

                {canEditHospitals ? (
                  <Button
                    variant="secondary"
                    aria-label={`${editorMessages.edit}: ${
                      locale === 'bn' ? hospital.name_bn : hospital.name_en
                    }`}
                    ref={revealTarget(hospital.hospital_id)}
                    onClick={() => {
                      setSelectedHospitalId(null);
                      setEditing(hospital.hospital_id);
                    }}
                  >
                    {editorMessages.edit}
                  </Button>
                ) : null}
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
                            canDelete={canEditHospitals}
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
                            canDelete={canEditHospitals}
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
                            canDelete={canEditHospitals}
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
                            canDelete={canEditHospitals}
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
                            canDelete={canEditHospitals}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                      {
                        id: 'reports',
                        label: messages.reportsTab,
                        content: (
                          <StaffReportList
                            userId={userId}
                            hospitalId={hospital.hospital_id}
                            onCheckState={onCheckState}
                          />
                        ),
                      },
                      ...(canEditHospitals
                        ? [
                            {
                              id: 'admins',
                              label: messages.adminsTab,
                              content: (
                                <>
                                  <StaffHospitalAdminList
                                    userId={userId}
                                    hospitalId={hospital.hospital_id}
                                    onCheckState={onCheckState}
                                  />
                                  <StaffInvitePanel
                                    hospitalId={hospital.hospital_id}
                                    onCheckState={onCheckState}
                                  />
                                </>
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {state.status === 'unavailable' ? (
        <Button variant="secondary" onClick={() => onReload(null)}>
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
