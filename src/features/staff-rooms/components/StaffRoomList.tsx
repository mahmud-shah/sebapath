'use client';

import { useEffect, useId, useState } from 'react';

import { getStaffRoomEditorMessages } from '@/shared/i18n/get-staff-room-editor-messages';
import { getStaffRoomsMessages } from '@/shared/i18n/get-staff-rooms-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffRooms } from '../services/fetch-staff-rooms';
import type { StaffRoom } from '../types/staff-room';
import type { StaffRoomsResult } from '../types/staff-rooms-result';
import { StaffRoomEditor } from './StaffRoomEditor';
import styles from './StaffRoomList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  onCheckState: () => void;
}>;

type ListState = StaffRoomsResult | Readonly<{ status: 'loading' }>;

export function StaffRoomList(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <StaffRoomListContent
      key={`${props.userId}:${props.hospitalId}:${attempt}`}
      {...props}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function StaffRoomListContent({
  userId,
  hospitalId,
  onCheckState,
  onRetry,
}: Props & Readonly<{ onRetry: () => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffRoomsMessages(locale);
  const editorMessages = getStaffRoomEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [editing, setEditing] = useState<StaffRoom | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffRoomsResult;

      try {
        result = await fetchStaffRooms(userId, { hospitalId }, controller.signal);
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

  const rooms = state.status === 'resolved' ? state.data.rooms : [];
  const feedback =
    state.status === 'resolved'
      ? rooms.length === 0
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
        <StaffRoomEditor
          userId={userId}
          hospitalId={hospitalId}
          room={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onRetry}
          onCheckState={onCheckState}
        />
      ) : null}

      {editing === undefined && rooms.length > 0 ? (
        <ul className={styles.list}>
          {rooms.map((room) => (
            <li key={room.room_id} className={styles.room}>
              <p lang={locale} className={styles.name}>
                {locale === 'bn' ? room.name_bn : room.name_en}
              </p>

              <p lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                {locale === 'bn' ? room.name_en : room.name_bn}
              </p>

              <p lang={locale} className={styles.location}>
                {locale === 'bn' ? room.building_name_bn : room.building_name_en},{' '}
                {locale === 'bn' ? room.floor_label_bn : room.floor_label_en}, {messages.roomNumber}{' '}
                {room.room_number}
              </p>

              <span className={styles.label}>
                {room.is_active ? messages.active : messages.inactive}
              </span>

              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  aria-label={`${editorMessages.edit}: ${locale === 'bn' ? room.name_bn : room.name_en}`}
                  onClick={() => setEditing(room)}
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
