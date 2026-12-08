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
import { fetchStaffDepartments } from '@/features/staff-departments/services/fetch-staff-departments';
import type { StaffDepartment } from '@/features/staff-departments/types/staff-department';
import { appConfig } from '@/shared/config/app';
import { getStaffRoomEditorMessages } from '@/shared/i18n/get-staff-room-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';

import { sendStaffRoomChange } from '../services/send-staff-room-change';
import type { StaffRoom, StaffRoomChange } from '../types/staff-room';
import type { StaffRoomSaveResult } from '../types/staff-room-save-result';
import {
  buildStaffRoomChange,
  getStaffRoomFormValues,
  type StaffRoomFormValues,
} from '../utils/build-staff-room-change';
import { staffRoomChangeSchema } from '../utils/staff-room.schema';
import styles from './StaffRoomEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  room: StaffRoom | null;
  onCancel: () => void;
  onReload: (recordId: string | null) => void;
  onCheckState: () => void;
}>;

type Field = Exclude<keyof StaffRoomFormValues, 'isActive'>;

type DepartmentsState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'resolved'; departments: readonly StaffDepartment[] }>
  | Readonly<{ status: 'failed' }>;

const fieldOrder: readonly Field[] = [
  'slug',
  'nameBn',
  'nameEn',
  'departmentId',
  'buildingNameBn',
  'buildingNameEn',
  'floorNumber',
  'floorLabelBn',
  'floorLabelEn',
  'roomNumber',
  'landmarkBn',
  'landmarkEn',
  'directionsBn',
  'directionsEn',
  'mapLatitude',
  'mapLongitude',
  'mapTargetType',
  'mapConfirmed',
];

function toField(path: PropertyKey | undefined): Field | null {
  if (path === 'mapVerifiedAt') {
    return 'mapConfirmed';
  }

  return fieldOrder.find((field) => field === path) ?? null;
}

export function StaffRoomEditor(props: Props) {
  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.room?.room_id ?? 'new'}:${
        props.room?.revision ?? 'new'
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
  room,
  onCancel,
  onReload,
  onCheckState,
}: Props) {
  const { locale } = usePreferences();
  const messages = getStaffRoomEditorMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [values, setValues] = useState<StaffRoomFormValues>(() => getStaffRoomFormValues(room));
  const [errors, setErrors] = useState<Partial<Record<Field, boolean>>>({});
  const [review, setReview] = useState<StaffRoomChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<StaffRoomSaveResult['status'] | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [deleteActive, setDeleteActive] = useState(false);
  const [departmentsAttempt, setDepartmentsAttempt] = useState(0);
  const [departmentsState, setDepartmentsState] = useState<DepartmentsState>({
    status: 'loading',
  });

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
      let nextState: DepartmentsState;

      try {
        const result = await fetchStaffDepartments(userId, { hospitalId }, controller.signal);

        nextState =
          result.status === 'resolved'
            ? { status: 'resolved', departments: result.data.departments }
            : { status: 'failed' };
      } catch {
        nextState = { status: 'failed' };
      }

      if (active && !controller.signal.aborted) {
        setDepartmentsState(nextState);
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, hospitalId, departmentsAttempt]);

  const recoverable =
    outcome === null ||
    outcome === 'invalid' ||
    outcome === 'slug-conflict' ||
    outcome === 'unavailable';

  const blocked = !recoverable;
  const needsAccessCheck =
    outcome === 'signed-out' ||
    outcome === 'mfa-required' ||
    outcome === 'account-unavailable' ||
    outcome === 'forbidden' ||
    outcome === 'hospital-not-found';

  const departments = departmentsState.status === 'resolved' ? departmentsState.departments : [];
  const canSave = departmentsState.status === 'resolved';

  function update<K extends keyof StaffRoomFormValues>(field: K, value: StaffRoomFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function fieldError(field: Field) {
    return errors[field] ? { error: messages.fieldError } : {};
  }

  function departmentName(departmentId: string | null) {
    const department = departments.find((item) => item.department_id === departmentId);

    if (!department) {
      return messages.noDepartment;
    }

    return locale === 'bn' ? department.name_bn : department.name_en;
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || busy || blocked || review !== null || deleteActive || !canSave) {
      return;
    }

    if (room !== null && room.hospital_id !== hospitalId) {
      setOutcome('hospital-not-found');
      return;
    }

    const parsed = staffRoomChangeSchema.safeParse(buildStaffRoomChange(hospitalId, room, values));

    if (!parsed.success) {
      const nextErrors: Partial<Record<Field, boolean>> = {};

      for (const issue of parsed.error.issues) {
        const field = toField(issue.path[0]);

        if (field) {
          nextErrors[field] = true;
        }
      }

      setErrors(nextErrors);
      setOutcome('invalid');

      const firstField = fieldOrder.find((field) => nextErrors[field]);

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

    let result: StaffRoomSaveResult;

    try {
      result = await sendStaffRoomChange(review);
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
      setSavedId(result.data.room_id);
    }
  }

  function formatVerifiedAt(change: StaffRoomChange) {
    if (change.mapVerifiedAt === null) {
      return messages.notProvided;
    }

    if (change.mapVerifiedAt !== room?.map_verified_at) {
      return messages.mapVerifiedNow;
    }

    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeZone: appConfig.timezone,
    }).format(new Date(change.mapVerifiedAt));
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
        {room === null ? messages.create : messages.edit}
      </h5>

      <fieldset
        className={styles.fields}
        disabled={busy || blocked || review !== null || deleteActive}
      >
        <Input
          id={`${id}-slug`}
          name="slug"
          label={messages.slug}
          hint={messages.slugHint}
          value={values.slug}
          onChange={(event) => update('slug', event.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          required
          {...fieldError('slug')}
        />

        <Input
          id={`${id}-name-bn`}
          name="nameBn"
          label={messages.nameBn}
          value={values.nameBn}
          onChange={(event) => update('nameBn', event.target.value)}
          lang="bn"
          required
          {...fieldError('nameBn')}
        />

        <Input
          id={`${id}-name-en`}
          name="nameEn"
          label={messages.nameEn}
          value={values.nameEn}
          onChange={(event) => update('nameEn', event.target.value)}
          lang="en"
          required
          {...fieldError('nameEn')}
        />

        <div className={styles.field}>
          <Select
            id={`${id}-department`}
            name="departmentId"
            label={messages.department}
            value={values.departmentId}
            onChange={(event) => update('departmentId', event.target.value)}
            disabled={!canSave}
            aria-invalid={errors.departmentId ? true : undefined}
          >
            <option value="">{messages.noDepartment}</option>
            {departments.map((department) => (
              <option key={department.department_id} value={department.department_id}>
                {locale === 'bn' ? department.name_bn : department.name_en}
                {department.is_active ? '' : ` ${messages.inactiveDepartment}`}
              </option>
            ))}
          </Select>

          {departmentsState.status === 'loading' ? (
            <p role="status" className={styles.hint}>
              {messages.departmentsLoading}
            </p>
          ) : null}

          {departmentsState.status === 'failed' ? (
            <div className={styles.inlineAlert}>
              <p role="alert" className={styles.error}>
                {messages.departmentsUnavailable}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setDepartmentsState({ status: 'loading' });
                  setDepartmentsAttempt((value) => value + 1);
                }}
              >
                {messages.retryDepartments}
              </Button>
            </div>
          ) : null}
        </div>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>{messages.location}</legend>

          <Input
            id={`${id}-building-bn`}
            name="buildingNameBn"
            label={messages.buildingNameBn}
            value={values.buildingNameBn}
            onChange={(event) => update('buildingNameBn', event.target.value)}
            lang="bn"
            required
            {...fieldError('buildingNameBn')}
          />

          <Input
            id={`${id}-building-en`}
            name="buildingNameEn"
            label={messages.buildingNameEn}
            value={values.buildingNameEn}
            onChange={(event) => update('buildingNameEn', event.target.value)}
            lang="en"
            required
            {...fieldError('buildingNameEn')}
          />

          <Input
            id={`${id}-floor-number`}
            name="floorNumber"
            label={messages.floorNumber}
            hint={messages.floorNumberHint}
            value={values.floorNumber}
            onChange={(event) => update('floorNumber', event.target.value)}
            inputMode="numeric"
            required
            {...fieldError('floorNumber')}
          />

          <Input
            id={`${id}-floor-bn`}
            name="floorLabelBn"
            label={messages.floorLabelBn}
            hint={messages.floorLabelBnHint}
            value={values.floorLabelBn}
            onChange={(event) => update('floorLabelBn', event.target.value)}
            lang="bn"
            required
            {...fieldError('floorLabelBn')}
          />

          <Input
            id={`${id}-floor-en`}
            name="floorLabelEn"
            label={messages.floorLabelEn}
            hint={messages.floorLabelEnHint}
            value={values.floorLabelEn}
            onChange={(event) => update('floorLabelEn', event.target.value)}
            lang="en"
            required
            {...fieldError('floorLabelEn')}
          />

          <Input
            id={`${id}-room-number`}
            name="roomNumber"
            label={messages.roomNumber}
            value={values.roomNumber}
            onChange={(event) => update('roomNumber', event.target.value)}
            required
            {...fieldError('roomNumber')}
          />
        </fieldset>

        <fieldset className={styles.group} aria-describedby={`${id}-guidance-hint`}>
          <legend className={styles.legend}>{messages.guidance}</legend>

          <p id={`${id}-guidance-hint`} className={styles.hint}>
            {messages.guidanceHint}
          </p>

          <Input
            id={`${id}-landmark-bn`}
            name="landmarkBn"
            label={messages.landmarkBn}
            value={values.landmarkBn}
            onChange={(event) => update('landmarkBn', event.target.value)}
            lang="bn"
            {...fieldError('landmarkBn')}
          />

          <Input
            id={`${id}-landmark-en`}
            name="landmarkEn"
            label={messages.landmarkEn}
            value={values.landmarkEn}
            onChange={(event) => update('landmarkEn', event.target.value)}
            lang="en"
            {...fieldError('landmarkEn')}
          />

          <TextArea
            id={`${id}-directions-bn`}
            name="directionsBn"
            label={messages.directionsBn}
            value={values.directionsBn}
            onChange={(event) => update('directionsBn', event.target.value)}
            lang="bn"
            rows={4}
            {...fieldError('directionsBn')}
          />

          <TextArea
            id={`${id}-directions-en`}
            name="directionsEn"
            label={messages.directionsEn}
            value={values.directionsEn}
            onChange={(event) => update('directionsEn', event.target.value)}
            lang="en"
            rows={4}
            {...fieldError('directionsEn')}
          />
        </fieldset>

        <fieldset className={styles.group} aria-describedby={`${id}-map-hint`}>
          <legend className={styles.legend}>{messages.map}</legend>

          <p id={`${id}-map-hint`} className={styles.hint}>
            {messages.mapHint}
          </p>

          <Input
            id={`${id}-latitude`}
            name="mapLatitude"
            label={messages.mapLatitude}
            hint={messages.coordinateHint}
            value={values.mapLatitude}
            onChange={(event) => update('mapLatitude', event.target.value)}
            inputMode="decimal"
            {...fieldError('mapLatitude')}
          />

          <Input
            id={`${id}-longitude`}
            name="mapLongitude"
            label={messages.mapLongitude}
            hint={messages.coordinateHint}
            value={values.mapLongitude}
            onChange={(event) => update('mapLongitude', event.target.value)}
            inputMode="decimal"
            {...fieldError('mapLongitude')}
          />

          <Select
            id={`${id}-map-target`}
            name="mapTargetType"
            label={messages.mapTargetType}
            value={values.mapTargetType}
            onChange={(event) => {
              const target = event.target.value;
              update('mapTargetType', target === 'building' || target === 'entrance' ? target : '');
            }}
            aria-invalid={errors.mapTargetType ? true : undefined}
          >
            <option value="">{messages.mapTargetNone}</option>
            <option value="building">{messages.mapTargetBuilding}</option>
            <option value="entrance">{messages.mapTargetEntrance}</option>
          </Select>

          <label className={styles.checkbox}>
            <input
              type="checkbox"
              name="mapConfirmed"
              checked={values.mapConfirmed}
              onChange={(event) => update('mapConfirmed', event.target.checked)}
              aria-invalid={errors.mapConfirmed ? true : undefined}
              aria-describedby={`${id}-map-confirm-hint`}
            />
            <span>{messages.mapConfirm}</span>
          </label>

          <p
            id={`${id}-map-confirm-hint`}
            className={errors.mapConfirmed ? styles.error : styles.hint}
          >
            {errors.mapConfirmed ? messages.mapConfirmError : messages.mapConfirmHint}
          </p>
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

        <p id={`${id}-active-hint`} className={styles.hint}>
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
            <dt>{messages.slug}</dt>
            <dd>{review.slug}</dd>
            <dt>{messages.nameBn}</dt>
            <dd lang="bn">{review.nameBn}</dd>
            <dt>{messages.nameEn}</dt>
            <dd lang="en">{review.nameEn}</dd>
            <dt>{messages.department}</dt>
            <dd>{departmentName(review.departmentId)}</dd>
            <dt>{messages.location}</dt>
            <dd lang="bn">
              {review.buildingNameBn}, {review.floorLabelBn}, {review.roomNumber}
            </dd>
            <dd lang="en">
              {review.buildingNameEn}, {review.floorLabelEn}, {review.roomNumber}
            </dd>
            <dt>{messages.floorNumber}</dt>
            <dd>{review.floorNumber}</dd>
            <dt>{messages.landmarkBn}</dt>
            <dd lang="bn">{review.landmarkBn ?? messages.notProvided}</dd>
            <dt>{messages.landmarkEn}</dt>
            <dd lang="en">{review.landmarkEn ?? messages.notProvided}</dd>
            <dt>{messages.directionsBn}</dt>
            <dd lang="bn" className={styles.multiline}>
              {review.directionsBn ?? messages.notProvided}
            </dd>
            <dt>{messages.directionsEn}</dt>
            <dd lang="en" className={styles.multiline}>
              {review.directionsEn ?? messages.notProvided}
            </dd>
            <dt>{messages.map}</dt>
            <dd>
              {review.mapLatitude === null || review.mapLongitude === null
                ? messages.notProvided
                : `${review.mapLatitude}, ${review.mapLongitude} · ${
                    review.mapTargetType === 'entrance'
                      ? messages.mapTargetEntrance
                      : messages.mapTargetBuilding
                  }`}
            </dd>
            <dt>{messages.mapVerifiedAt}</dt>
            <dd>{formatVerifiedAt(review)}</dd>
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
            <Button variant="secondary" onClick={() => onReload(savedId ?? room?.room_id ?? null)}>
              {messages.reload}
            </Button>
          )}
        </div>
      ) : null}
      {canDelete && room !== null ? (
        <StaffDeleteControl
          kind="room"
          hospitalId={hospitalId}
          recordId={room.room_id}
          expectedRevision={room.revision}
          disabled={busy || blocked || review !== null}
          onActiveChange={setDeleteActive}
          onDeleted={() => onReload(null)}
          onReload={() => onReload(room.room_id)}
          onCheckState={onCheckState}
        />
      ) : null}
    </form>
  );
}
