'use client';

import { useEffect, useId, useState } from 'react';

import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
import { getStaffDepartmentEditorMessages } from '@/shared/i18n/get-staff-department-editor-messages';
import { getStaffDepartmentsMessages } from '@/shared/i18n/get-staff-departments-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffDepartments } from '../services/fetch-staff-departments';
import type { StaffDepartment } from '../types/staff-department';
import type { StaffDepartmentsResult } from '../types/staff-departments-result';
import { StaffDepartmentEditor } from './StaffDepartmentEditor';
import styles from './StaffDepartmentList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  onCheckState: () => void;
}>;

type ListState = StaffDepartmentsResult | Readonly<{ status: 'loading' }>;

export function StaffDepartmentList(props: Props) {
  const [reload, setReload] = useState<Readonly<{ attempt: number; revealId: string | null }>>({
    attempt: 0,
    revealId: null,
  });

  return (
    <StaffDepartmentListContent
      key={`${props.userId}:${props.hospitalId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      onReload={(revealId) => setReload((current) => ({ attempt: current.attempt + 1, revealId }))}
    />
  );
}

function StaffDepartmentListContent({
  userId,
  hospitalId,
  canDelete,
  onCheckState,
  revealId,
  onReload,
}: Props & Readonly<{ revealId: string | null; onReload: (revealId: string | null) => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffDepartmentsMessages(locale);
  const editorMessages = getStaffDepartmentEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');
  const [editing, setEditing] = useState<StaffDepartment | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffDepartmentsResult;

      try {
        result = await fetchStaffDepartments(userId, { hospitalId }, controller.signal);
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

  const departments = state.status === 'resolved' ? state.data.departments : [];
  const feedback =
    state.status === 'resolved'
      ? departments.length === 0
        ? messages.empty
        : ''
      : messages[state.status];

  const needsAccessCheck =
    state.status !== 'loading' && state.status !== 'resolved' && state.status !== 'unavailable';

  return (
    <section
      className={styles.section}
      aria-labelledby={headingId}
      aria-busy={state.status === 'loading'}
    >
      <h4 id={headingId} className={styles.heading}>
        {messages.heading}
      </h4>

      <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {feedback}
      </p>

      {editing === undefined && state.status === 'resolved' ? (
        <Button variant="secondary" onClick={() => setEditing(null)}>
          {editorMessages.create}
        </Button>
      ) : null}

      {editing !== undefined && state.status === 'resolved' ? (
        <StaffDepartmentEditor
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          department={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onReload}
          onCheckState={onCheckState}
        />
      ) : null}

      {editing === undefined && departments.length > 0 ? (
        <ul className={styles.list}>
          {departments.map((department) => (
            <li key={department.department_id} className={styles.department}>
              <p lang={locale} className={styles.name}>
                {locale === 'bn' ? department.name_bn : department.name_en}
              </p>

              <p lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                {locale === 'bn' ? department.name_en : department.name_bn}
              </p>

              <span className={styles.label}>
                {department.is_active ? messages.active : messages.inactive}
              </span>

              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  aria-label={`${editorMessages.edit}: ${
                    locale === 'bn' ? department.name_bn : department.name_en
                  }`}
                  ref={revealTarget(department.department_id)}
                  onClick={() => setEditing(department)}
                >
                  {editorMessages.edit}
                </Button>
              </div>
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
