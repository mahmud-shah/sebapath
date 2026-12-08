'use client';

import { useEffect, useId, useState } from 'react';

import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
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
  canDelete: boolean;
  onCheckState: () => void;
}>;

type ListState = StaffRoomsResult | Readonly<{ status: 'loading' }>;

export function StaffRoomList(props: Props) {
  const [reload, setReload] = useState<Readonly<{ attempt: number; revealId: string | null }>>({
    attempt: 0,
    revealId: null,
  });

  return (
    <StaffRoomListContent
      key={`${props.userId}:${props.hospitalId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      onReload={(revealId) => setReload((current) => ({ attempt: current.attempt + 1, revealId }))}
    />
  );
}

function StaffRoomListContent({
  userId,
  hospitalId,
  canDelete,
  onCheckState,
  revealId,
  onReload,
}: Props & Readonly<{ revealId: string | null; onReload: (revealId: string | null) => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffRoomsMessages(locale);
  const editorMessages = getStaffRoomEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');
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
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          room={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onReload}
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
                  ref={revealTarget(room.room_id)}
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
