'use client';

import { useEffect, useId, useState } from 'react';

import { appConfig } from '@/shared/config/app';
import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
import { getStaffNoticeEditorMessages } from '@/shared/i18n/get-staff-notice-editor-messages';
import { getStaffNoticesMessages } from '@/shared/i18n/get-staff-notices-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffNotices } from '../services/fetch-staff-notices';
import type { StaffNotice } from '../types/staff-notice';
import type { StaffNoticesResult } from '../types/staff-notices-result';
import { StaffNoticeEditor } from './StaffNoticeEditor';
import styles from './StaffNoticeList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  onCheckState: () => void;
}>;

type ListState = StaffNoticesResult | Readonly<{ status: 'loading' }>;

export function StaffNoticeList(props: Props) {
  const [reload, setReload] = useState<Readonly<{ attempt: number; revealId: string | null }>>({
    attempt: 0,
    revealId: null,
  });

  return (
    <StaffNoticeListContent
      key={`${props.userId}:${props.hospitalId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      onReload={(revealId) => setReload((current) => ({ attempt: current.attempt + 1, revealId }))}
    />
  );
}

function StaffNoticeListContent({
  userId,
  hospitalId,
  canDelete,
  onCheckState,
  revealId,
  onReload,
}: Props & Readonly<{ revealId: string | null; onReload: (revealId: string | null) => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffNoticesMessages(locale);
  const editorMessages = getStaffNoticeEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');
  const [editing, setEditing] = useState<StaffNotice | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffNoticesResult;

      try {
        result = await fetchStaffNotices(userId, { hospitalId }, controller.signal);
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

  const notices = state.status === 'resolved' ? state.data.notices : [];
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: appConfig.timezone,
  });
  const feedback =
    state.status === 'resolved'
      ? notices.length === 0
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
        <StaffNoticeEditor
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          notice={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onReload}
          onCheckState={onCheckState}
        />
      ) : null}

      {editing === undefined && notices.length > 0 ? (
        <ul className={styles.list}>
          {notices.map((notice) => {
            const title = locale === 'bn' ? notice.title_bn : notice.title_en;

            return (
              <li key={notice.notice_id} className={styles.item}>
                <p lang={locale} className={styles.name}>
                  {title}
                </p>

                <p className={styles.secondaryName}>{editorMessages[notice.notice_type]}</p>

                <dl className={styles.schedule}>
                  <dt>{messages.starts}</dt>
                  <dd>{dateTime.format(new Date(notice.starts_at))}</dd>
                  <dt>{messages.ends}</dt>
                  <dd>
                    {notice.ends_at === null
                      ? messages.noEnd
                      : dateTime.format(new Date(notice.ends_at))}
                  </dd>
                </dl>

                <span className={styles.label}>
                  {notice.is_active ? messages.active : messages.inactive}
                </span>

                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    aria-label={`${editorMessages.edit}: ${title}`}
                    ref={revealTarget(notice.notice_id)}
                    onClick={() => setEditing(notice)}
                  >
                    {editorMessages.edit}
                  </Button>
                </div>
              </li>
            );
          })}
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
