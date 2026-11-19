'use client';

import { useEffect, useId, useState } from 'react';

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
  onCheckState: () => void;
}>;

type ListState = StaffChecklistItemsResult | Readonly<{ status: 'loading' }>;

export function StaffChecklistItemList(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <StaffChecklistItemListContent
      key={`${props.userId}:${props.hospitalId}:${attempt}`}
      {...props}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function StaffChecklistItemListContent({
  userId,
  hospitalId,
  onCheckState,
  onRetry,
}: Props & Readonly<{ onRetry: () => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffChecklistItemsMessages(locale);
  const editorMessages = getStaffChecklistItemEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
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
          userId={userId}
          hospitalId={hospitalId}
          item={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onRetry}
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
