'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type FormEvent,
} from 'react';

import { StaffDeleteControl } from '@/features/staff-deletion/components/StaffDeleteControl';
import { noticeTypes, toNoticeType } from '@/features/notices/utils/notice-type';
import { fetchStaffRooms } from '@/features/staff-rooms/services/fetch-staff-rooms';
import type { StaffRoom } from '@/features/staff-rooms/types/staff-room';
import { fetchStaffTests } from '@/features/staff-tests/services/fetch-staff-tests';
import type { StaffTest } from '@/features/staff-tests/types/staff-test';
import { appConfig } from '@/shared/config/app';
import { getStaffNoticeEditorMessages } from '@/shared/i18n/get-staff-notice-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';

import { sendStaffNoticeChange } from '../services/send-staff-notice-change';
import type { StaffNotice, StaffNoticeChange } from '../types/staff-notice';
import type { StaffNoticeSaveResult } from '../types/staff-notice-save-result';
import {
  buildStaffNoticeChange,
  getStaffNoticeFormValues,
  type StaffNoticeFormValues,
} from '../utils/build-staff-notice-change';
import { timestampMicroseconds } from '../utils/notice-time';
import { staffNoticeChangeSchema } from '../utils/staff-notice.schema';
import styles from './StaffNoticeEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  notice: StaffNotice | null;
  onCancel: () => void;
  onReload: (recordId: string | null) => void;
  onCheckState: () => void;
}>;

type Field = 'titleBn' | 'titleEn' | 'messageBn' | 'messageEn' | 'startsAt' | 'endsAt';

type OptionsState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'resolved'; tests: readonly StaffTest[]; rooms: readonly StaffRoom[] }>
  | Readonly<{ status: 'failed' }>;

const fieldOrder: readonly Field[] = [
  'titleBn',
  'titleEn',
  'messageBn',
  'messageEn',
  'startsAt',
  'endsAt',
];

function toField(path: PropertyKey | undefined): Field | null {
  return fieldOrder.find((field) => field === path) ?? null;
}

export function StaffNoticeEditor(props: Props) {
  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.notice?.notice_id ?? 'new'}:${
        props.notice?.revision ?? 'new'
      }`}
      {...props}
    />
  );
}

function TextArea({
  id,
  label,
  error,
  ...props
}: Omit<ComponentPropsWithoutRef<'textarea'>, 'id'> & {
  id: string;
  label: string;
  error?: string;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>

      <textarea
        {...props}
        id={id}
        className={styles.textarea}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />

      {error ? (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function EditorContent({
  userId,
  hospitalId,
  canDelete,
  notice,
  onCancel,
  onReload,
  onCheckState,
}: Props) {
  const { locale } = usePreferences();
  const messages = getStaffNoticeEditorMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [values, setValues] = useState<StaffNoticeFormValues>(() =>
    getStaffNoticeFormValues(notice),
  );
  const [errors, setErrors] = useState<Partial<Record<Field, boolean>>>({});
  const [review, setReview] = useState<StaffNoticeChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<StaffNoticeSaveResult['status'] | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [deleteActive, setDeleteActive] = useState(false);
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const [optionsState, setOptionsState] = useState<OptionsState>({ status: 'loading' });

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (review !== null) {
      confirmButton.current?.focus();
    }
  }, [review]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let nextState: OptionsState;

      try {
        const [tests, rooms] = await Promise.all([
          fetchStaffTests(userId, { hospitalId }, controller.signal),
          fetchStaffRooms(userId, { hospitalId }, controller.signal),
        ]);

        nextState =
          tests.status === 'resolved' && rooms.status === 'resolved'
            ? { status: 'resolved', tests: tests.data.tests, rooms: rooms.data.rooms }
            : { status: 'failed' };
      } catch {
        nextState = { status: 'failed' };
      }

      if (active && !controller.signal.aborted) {
        setOptionsState(nextState);
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, hospitalId, optionsAttempt]);

  const recoverable = outcome === null || outcome === 'invalid' || outcome === 'unavailable';
  const blocked = !recoverable;
  const needsAccessCheck =
    outcome === 'signed-out' ||
    outcome === 'mfa-required' ||
    outcome === 'account-unavailable' ||
    outcome === 'forbidden' ||
    outcome === 'hospital-not-found';

  const tests = optionsState.status === 'resolved' ? optionsState.tests : [];
  const rooms = optionsState.status === 'resolved' ? optionsState.rooms : [];
  const canSave = optionsState.status === 'resolved';

  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: appConfig.timezone,
  });

  function update<K extends keyof StaffNoticeFormValues>(
    field: K,
    value: StaffNoticeFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function fieldError(field: Field) {
    return errors[field]
      ? { error: field === 'endsAt' ? messages.endError : messages.fieldError }
      : {};
  }

  function recordName(record: StaffTest | StaffRoom) {
    return `${locale === 'bn' ? record.name_bn : record.name_en}${
      record.is_active ? '' : ` ${messages.inactiveOption}`
    }`;
  }

  function testName(testId: string | null) {
    const test = tests.find((item) => item.test_id === testId);
    return test ? recordName(test) : messages.noTest;
  }

  function roomName(roomId: string | null) {
    const room = rooms.find((item) => item.room_id === roomId);
    return room ? recordName(room) : messages.noRoom;
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || busy || blocked || review !== null || deleteActive || !canSave) {
      return;
    }

    if (notice !== null && notice.hospital_id !== hospitalId) {
      setOutcome('hospital-not-found');
      return;
    }

    const parsed = staffNoticeChangeSchema.safeParse(
      buildStaffNoticeChange(hospitalId, notice, values),
    );

    const nextErrors: Partial<Record<Field, boolean>> = {};

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = toField(issue.path[0]);

        if (field) {
          nextErrors[field] = true;
        }
      }
    } else if (parsed.data.startsAt === null && parsed.data.endsAt !== null) {
      const end = timestampMicroseconds(parsed.data.endsAt);

      if (end !== null && end <= BigInt(Date.now()) * 1000n) {
        nextErrors.endsAt = true;
      }
    }

    const firstField = fieldOrder.find((field) => nextErrors[field]);

    if (!parsed.success || firstField) {
      setErrors(nextErrors);
      setOutcome('invalid');

      if (firstField) {
        event.currentTarget.querySelector<HTMLElement>(`[name="${firstField}"]`)?.focus();
      }

      return;
    }

    setErrors({});
    setOutcome(null);
    setReview(parsed.data);
  }

  async function confirm() {
    if (review === null || submitting.current || blocked) {
      return;
    }

    submitting.current = true;
    setBusy(true);

    let result: StaffNoticeSaveResult;

    try {
      result = await sendStaffNoticeChange(review);
    } catch {
      result = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    submitting.current = false;
    setBusy(false);
    setReview(null);
    setOutcome(result.status);

    if (result.status === 'saved') {
      setSavedId(result.data.notice_id);
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={prepare}
      noValidate
      aria-labelledby={`${id}-heading`}
      aria-busy={busy}
    >
      <h5 id={`${id}-heading`} className={styles.heading}>
        {notice === null ? messages.create : messages.edit}
      </h5>

      <fieldset
        className={styles.fields}
        disabled={busy || blocked || review !== null || deleteActive}
      >
        <Select
          id={`${id}-type`}
          name="noticeType"
          label={messages.noticeType}
          value={values.noticeType}
          onChange={(event) => update('noticeType', toNoticeType(event.target.value))}
        >
          {noticeTypes.map((type) => (
            <option key={type} value={type}>
              {messages[type]}
            </option>
          ))}
        </Select>

        <Input
          id={`${id}-title-bn`}
          name="titleBn"
          label={messages.titleBn}
          value={values.titleBn}
          onChange={(event) => update('titleBn', event.target.value)}
          lang="bn"
          required
          {...fieldError('titleBn')}
        />

        <Input
          id={`${id}-title-en`}
          name="titleEn"
          label={messages.titleEn}
          value={values.titleEn}
          onChange={(event) => update('titleEn', event.target.value)}
          lang="en"
          required
          {...fieldError('titleEn')}
        />

        <TextArea
          id={`${id}-message-bn`}
          name="messageBn"
          label={messages.messageBn}
          value={values.messageBn}
          onChange={(event) => update('messageBn', event.target.value)}
          lang="bn"
          rows={4}
          required
          {...fieldError('messageBn')}
        />

        <TextArea
          id={`${id}-message-en`}
          name="messageEn"
          label={messages.messageEn}
          value={values.messageEn}
          onChange={(event) => update('messageEn', event.target.value)}
          lang="en"
          rows={4}
          required
          {...fieldError('messageEn')}
        />

        <fieldset className={styles.group} aria-describedby={`${id}-links-hint`}>
          <legend className={styles.legend}>{messages.links}</legend>

          <p id={`${id}-links-hint`} className={styles.hint}>
            {messages.linksHint}
          </p>

          <Select
            id={`${id}-test`}
            name="testId"
            label={messages.test}
            value={values.testId}
            onChange={(event) => update('testId', event.target.value)}
            disabled={!canSave}
          >
            <option value="">{messages.noTest}</option>
            {tests.map((test) => (
              <option key={test.test_id} value={test.test_id}>
                {recordName(test)}
              </option>
            ))}
          </Select>

          <Select
            id={`${id}-room`}
            name="roomId"
            label={messages.room}
            value={values.roomId}
            onChange={(event) => update('roomId', event.target.value)}
            disabled={!canSave}
          >
            <option value="">{messages.noRoom}</option>
            {rooms.map((room) => (
              <option key={room.room_id} value={room.room_id}>
                {recordName(room)}
              </option>
            ))}
          </Select>

          {optionsState.status === 'loading' ? (
            <p role="status" className={styles.hint}>
              {messages.optionsLoading}
            </p>
          ) : null}

          {optionsState.status === 'failed' ? (
            <div className={styles.inlineAlert}>
              <p role="alert" className={styles.error}>
                {messages.optionsUnavailable}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setOptionsState({ status: 'loading' });
                  setOptionsAttempt((value) => value + 1);
                }}
              >
                {messages.retryOptions}
              </Button>
            </div>
          ) : null}
        </fieldset>

        <fieldset className={styles.group} aria-describedby={`${id}-schedule-hint`}>
          <legend className={styles.legend}>{messages.schedule}</legend>

          <p id={`${id}-schedule-hint`} className={styles.hint}>
            {messages.scheduleHint}
          </p>

          <Input
            id={`${id}-starts-at`}
            name="startsAt"
            type="datetime-local"
            label={messages.startsAt}
            value={values.startsAt}
            onChange={(event) => update('startsAt', event.target.value)}
            {...fieldError('startsAt')}
          />

          <Input
            id={`${id}-ends-at`}
            name="endsAt"
            type="datetime-local"
            label={messages.endsAt}
            value={values.endsAt}
            onChange={(event) => update('endsAt', event.target.value)}
            {...fieldError('endsAt')}
          />
        </fieldset>

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={values.isActive}
            onChange={(event) => update('isActive', event.target.checked)}
            aria-describedby={`${id}-active-hint`}
          />
          <span>{messages.active}</span>
        </label>

        <p id={`${id}-active-hint`} className={styles.feedback}>
          {messages.inactiveHint}
        </p>
      </fieldset>

      <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {busy ? messages.saving : outcome === null ? '' : messages[outcome]}
      </p>

      {review !== null ? (
        <div className={styles.review}>
          <p className={styles.reviewTitle}>{messages.reviewTitle}</p>

          <dl className={styles.summary}>
            <dt>{messages.noticeType}</dt>
            <dd>{messages[review.noticeType]}</dd>
            <dt>{messages.titleBn}</dt>
            <dd lang="bn">{review.titleBn}</dd>
            <dt>{messages.titleEn}</dt>
            <dd lang="en">{review.titleEn}</dd>
            <dt>{messages.messageBn}</dt>
            <dd lang="bn" className={styles.multiline}>
              {review.messageBn}
            </dd>
            <dt>{messages.messageEn}</dt>
            <dd lang="en" className={styles.multiline}>
              {review.messageEn}
            </dd>
            <dt>{messages.test}</dt>
            <dd>{testName(review.testId)}</dd>
            <dt>{messages.room}</dt>
            <dd>{roomName(review.roomId)}</dd>
            <dt>{messages.startsAt}</dt>
            <dd>
              {review.startsAt === null
                ? messages.startsNow
                : dateTime.format(new Date(review.startsAt))}
            </dd>
            <dt>{messages.endsAt}</dt>
            <dd>
              {review.endsAt === null ? messages.noEnd : dateTime.format(new Date(review.endsAt))}
            </dd>
            <dt>{messages.active}</dt>
            <dd>{review.isActive ? messages.activeValue : messages.inactiveValue}</dd>
          </dl>

          <div className={styles.actions}>
            <Button ref={confirmButton} disabled={busy} onClick={() => void confirm()}>
              {messages.confirm}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setReview(null)}>
              {messages.back}
            </Button>
          </div>
        </div>
      ) : null}

      {!busy && !blocked && review === null && !deleteActive ? (
        <div className={styles.actions}>
          <Button type="submit" disabled={!canSave}>
            {messages.review}
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            {messages.cancel}
          </Button>
        </div>
      ) : null}

      {blocked ? (
        <div className={styles.actions}>
          <p className={styles.feedback}>{messages.reloadHint}</p>
          {needsAccessCheck ? (
            <Button variant="secondary" onClick={onCheckState}>
              {messages.checkAccess}
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => onReload(savedId ?? notice?.notice_id ?? null)}
            >
              {messages.reload}
            </Button>
          )}
        </div>
      ) : null}
      {canDelete && notice !== null ? (
        <StaffDeleteControl
          kind="notice"
          hospitalId={hospitalId}
          recordId={notice.notice_id}
          expectedRevision={notice.revision}
          disabled={busy || blocked || review !== null}
          onActiveChange={setDeleteActive}
          onDeleted={() => onReload(null)}
          onReload={() => onReload(notice.notice_id)}
          onCheckState={onCheckState}
        />
      ) : null}
    </form>
  );
}
