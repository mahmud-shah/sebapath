'use client';

import { useEffect, useId, useState } from 'react';

import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
import { getStaffChecklistItemEditorMessages } from '@/shared/i18n/get-staff-checklist-item-editor-messages';
import { getStaffChecklistItemsMessages } from '@/shared/i18n/get-staff-checklist-items-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffChecklistItems } from '../services/fetch-staff-checklist-items';
import type { StaffChecklistItem } from '../types/staff-checklist-item';
import type { StaffChecklistItemsResult } from '../types/staff-checklist-items-result';
import { StaffChecklistItemEditor } from './StaffChecklistItemEditor';
import styles from './StaffChecklistItemList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  onCheckState: () => void;
}>;

type ListState = StaffChecklistItemsResult | Readonly<{ status: 'loading' }>;

export function StaffChecklistItemList(props: Props) {
  const [reload, setReload] = useState<Readonly<{ attempt: number; revealId: string | null }>>({
    attempt: 0,
    revealId: null,
  });

  return (
    <StaffChecklistItemListContent
      key={`${props.userId}:${props.hospitalId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      onReload={(revealId) => setReload((current) => ({ attempt: current.attempt + 1, revealId }))}
    />
  );
}

function StaffChecklistItemListContent({
  userId,
  hospitalId,
  canDelete,
  onCheckState,
  revealId,
  onReload,
}: Props & Readonly<{ revealId: string | null; onReload: (revealId: string | null) => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffChecklistItemsMessages(locale);
  const editorMessages = getStaffChecklistItemEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');
  const [editing, setEditing] = useState<StaffChecklistItem | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffChecklistItemsResult;

      try {
        result = await fetchStaffChecklistItems(userId, { hospitalId }, controller.signal);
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

  const items = state.status === 'resolved' ? state.data.items : [];
  const feedback =
    state.status === 'resolved'
      ? items.length === 0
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
        <StaffChecklistItemEditor
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          item={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onReload}
          onCheckState={onCheckState}
        />
      ) : null}

      {editing === undefined && items.length > 0 ? (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.item_id} className={styles.item}>
              <p lang={locale} className={styles.name}>
                {locale === 'bn' ? item.name_bn : item.name_en}
              </p>

              <p lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                {locale === 'bn' ? item.name_en : item.name_bn}
              </p>

              <span className={styles.label}>
                {item.is_active ? messages.active : messages.inactive}
              </span>

              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  aria-label={`${editorMessages.edit}: ${
                    locale === 'bn' ? item.name_bn : item.name_en
                  }`}
                  ref={revealTarget(item.item_id)}
                  onClick={() => setEditing(item)}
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
