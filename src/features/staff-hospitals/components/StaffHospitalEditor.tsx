'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { StaffDeleteControl } from '@/features/staff-deletion/components/StaffDeleteControl';
import { appConfig } from '@/shared/config/app';
import { getStaffHospitalEditorMessages } from '@/shared/i18n/get-staff-hospital-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';

import { fetchStaffHospital } from '../services/fetch-staff-hospital';
import { sendStaffHospitalChange } from '../services/send-staff-hospital-change';
import type {
  StaffHospitalChange,
  StaffHospitalRecord,
  StaffHospitalRecordResult,
  StaffHospitalSaveResult,
} from '../types/staff-hospital-record';
import {
  buildStaffHospitalChange,
  getStaffHospitalFormValues,
  helplineNeedsConfirmation,
  type StaffHospitalFormValues,
} from '../utils/build-staff-hospital-change';
import { staffHospitalChangeSchema } from '../utils/staff-hospital-record.schema';
import styles from './StaffHospitalEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string | null;
  canDelete: boolean;
  onCancel: () => void;
  onReload: (hospitalId: string | null) => void;
  onCheckState: () => void;
}>;

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'resolved'; hospital: StaffHospitalRecord }>
  | Readonly<{ status: Exclude<StaffHospitalRecordResult['status'], 'resolved'> }>;

type Field = Exclude<keyof StaffHospitalFormValues, 'isDemo' | 'isActive'>;

const fieldOrder: readonly Field[] = [
  'slug',
  'nameBn',
  'nameEn',
  'helpline',
  'helplineConfirmed',
  'mapLatitude',
  'mapLongitude',
  'mapTargetType',
  'mapConfirmed',
];

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
]);

function toField(path: PropertyKey | undefined): Field | null {
  if (path === 'helplineVerified') {
    return 'helplineConfirmed';
  }

  if (path === 'mapVerifiedAt') {
    return 'mapConfirmed';
  }

  return fieldOrder.find((field) => field === path) ?? null;
}

export function StaffHospitalEditor(props: Props) {
  const [attempt, setAttempt] = useState(0);

  if (props.hospitalId === null) {
    return <EditorForm key={`${props.userId}:new`} {...props} hospital={null} />;
  }

  return (
    <EditorLoader
      key={`${props.userId}:${props.hospitalId}:${attempt}`}
      {...props}
      hospitalId={props.hospitalId}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function EditorLoader(props: Props & Readonly<{ hospitalId: string; onRetry: () => void }>) {
  const { userId, hospitalId, onCancel, onCheckState, onReload, onRetry } = props;
  const { locale } = usePreferences();
  const messages = getStaffHospitalEditorMessages(locale);
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffHospitalRecordResult;

      try {
        result = await fetchStaffHospital(userId, { hospitalId }, controller.signal);
      } catch {
        result = { status: 'unavailable' };
      }

      if (!active || controller.signal.aborted) {
        return;
      }

      setState(
        result.status === 'resolved'
          ? { status: 'resolved', hospital: result.data.hospital }
          : { status: result.status },
      );
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, hospitalId]);

  if (state.status === 'resolved') {
    return <EditorForm {...props} hospital={state.hospital} />;
  }

  if (state.status === 'loading') {
    return (
      <p role="status" className={styles.hint}>
        {messages.loading}
      </p>
    );
  }

  return (
    <div className={styles.actions}>
      <p role="alert" className={styles.error}>
        {messages.loadFailed}
      </p>

      {accessStatuses.has(state.status) ? (
        <Button variant="secondary" onClick={onCheckState}>
          {messages.checkAccess}
        </Button>
      ) : state.status === 'hospital-not-found' ? (
        <Button variant="secondary" onClick={() => onReload(null)}>
          {messages.reload}
        </Button>
      ) : (
        <Button variant="secondary" onClick={onRetry}>
          {messages.retryLoad}
        </Button>
      )}

      <Button variant="secondary" onClick={onCancel}>
        {messages.cancel}
      </Button>
    </div>
  );
}

function EditorForm({
  hospital,
  canDelete,
  onCancel,
  onReload,
  onCheckState,
}: Props & Readonly<{ hospital: StaffHospitalRecord | null }>) {
  const { locale } = usePreferences();
  const messages = getStaffHospitalEditorMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [values, setValues] = useState<StaffHospitalFormValues>(() =>
    getStaffHospitalFormValues(hospital),
  );
  const [errors, setErrors] = useState<Partial<Record<Field, boolean>>>({});
  const [review, setReview] = useState<StaffHospitalChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<StaffHospitalSaveResult['status'] | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [deleteActive, setDeleteActive] = useState(false);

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

  const blocked = !(
    outcome === null ||
    outcome === 'invalid' ||
    outcome === 'slug-conflict' ||
    outcome === 'unavailable'
  );
  const needsAccessCheck = outcome !== null && accessStatuses.has(outcome);
  const unconfirmed = buildStaffHospitalChange(hospital, {
    ...values,
    helplineConfirmed: false,
    mapConfirmed: false,
  });
  const storedHelplineDate =
    hospital !== null && unconfirmed.helpline === hospital.helpline
      ? hospital.helpline_verified_at
      : null;
  const storedMapDate =
    hospital !== null && unconfirmed.mapVerifiedAt === hospital.map_verified_at
      ? hospital.map_verified_at
      : null;

  function update<K extends keyof StaffHospitalFormValues>(
    field: K,
    value: StaffHospitalFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function fieldError(field: Field) {
    return errors[field] ? { error: messages.fieldError } : {};
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || busy || blocked || review !== null || deleteActive) {
      return;
    }

    const parsed = staffHospitalChangeSchema.safeParse(buildStaffHospitalChange(hospital, values));
    const nextErrors: Partial<Record<Field, boolean>> = {};

    if (parsed.success) {
      if (helplineNeedsConfirmation(hospital, parsed.data)) {
        nextErrors.helplineConfirmed = true;
      }
    } else {
      for (const issue of parsed.error.issues) {
        const field = toField(issue.path[0]);

        if (field) {
          nextErrors[field] = true;
        }
      }
    }

    if (!parsed.success || Object.keys(nextErrors).length > 0) {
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

    let result: StaffHospitalSaveResult;

    try {
      result = await sendStaffHospitalChange(review);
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
      setSavedId(result.data.hospital_id);
    }
  }

  function formatDate(value: string) {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeZone: appConfig.timezone,
    }).format(new Date(value));
  }

  function formatHelplineVerification(change: StaffHospitalChange) {
    if (change.helpline === null) {
      return messages.notProvided;
    }

    const verifiedAt = hospital?.helpline_verified_at ?? null;

    return change.helplineVerified || verifiedAt === null
      ? messages.verifiedNow
      : formatDate(verifiedAt);
  }

  function formatMapVerification(change: StaffHospitalChange) {
    if (change.mapVerifiedAt === null) {
      return messages.notProvided;
    }

    if (change.mapVerifiedAt !== hospital?.map_verified_at) {
      return messages.verifiedNow;
    }

    return formatDate(change.mapVerifiedAt);
  }

  return (
    <form
      className={styles.form}
      onSubmit={prepare}
      noValidate
      aria-labelledby={`${id}-heading`}
      aria-busy={busy}
    >
      <h3 id={`${id}-heading`} className={styles.heading}>
        {hospital === null ? messages.create : messages.edit}
      </h3>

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

        <fieldset className={styles.group}>
          <legend className={styles.legend}>{messages.helplineGroup}</legend>

          <Input
            id={`${id}-helpline`}
            name="helpline"
            label={messages.helpline}
            hint={messages.helplineHint}
            value={values.helpline}
            onChange={(event) => update('helpline', event.target.value)}
            inputMode="tel"
            autoComplete="off"
            {...fieldError('helpline')}
          />

          <label className={styles.checkbox}>
            <input
              type="checkbox"
              name="helplineConfirmed"
              checked={values.helplineConfirmed}
              onChange={(event) => update('helplineConfirmed', event.target.checked)}
              aria-invalid={errors.helplineConfirmed ? true : undefined}
              aria-describedby={`${id}-helpline-confirm-hint`}
            />
            <span>{messages.helplineConfirm}</span>
          </label>

          <p
            id={`${id}-helpline-confirm-hint`}
            className={errors.helplineConfirmed ? styles.error : styles.hint}
          >
            {errors.helplineConfirmed
              ? messages.helplineConfirmError
              : storedHelplineDate === null
                ? messages.helplineConfirmHint
                : `${messages.helplineVerifiedAt}: ${formatDate(storedHelplineDate)}. ${messages.keepVerificationHint}`}
          </p>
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
              update('mapTargetType', target === 'hospital' || target === 'entrance' ? target : '');
            }}
            aria-invalid={errors.mapTargetType ? true : undefined}
          >
            <option value="">{messages.mapTargetNone}</option>
            <option value="hospital">{messages.mapTargetHospital}</option>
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
            {errors.mapConfirmed
              ? messages.mapConfirmError
              : storedMapDate === null
                ? messages.mapConfirmHint
                : `${messages.mapVerifiedAt}: ${formatDate(storedMapDate)}. ${messages.keepVerificationHint}`}
          </p>
        </fieldset>

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={values.isDemo}
            onChange={(event) => update('isDemo', event.target.checked)}
            aria-describedby={`${id}-demo-hint`}
          />
          <span>{messages.demo}</span>
        </label>

        <p id={`${id}-demo-hint`} className={styles.hint}>
          {messages.demoHint}
        </p>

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
          {messages.activeHint}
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
            <dt>{messages.helpline}</dt>
            <dd>
              <bdi>{review.helpline ?? messages.notProvided}</bdi>
            </dd>
            <dt>{messages.helplineVerifiedAt}</dt>
            <dd>{formatHelplineVerification(review)}</dd>
            <dt>{messages.map}</dt>
            <dd>
              {review.mapLatitude === null || review.mapLongitude === null
                ? messages.notProvided
                : `${review.mapLatitude}, ${review.mapLongitude} · ${
                    review.mapTargetType === 'entrance'
                      ? messages.mapTargetEntrance
                      : messages.mapTargetHospital
                  }`}
            </dd>
            <dt>{messages.mapVerifiedAt}</dt>
            <dd>{formatMapVerification(review)}</dd>
            <dt>{messages.demo}</dt>
            <dd>{review.isDemo ? messages.demoValue : messages.realValue}</dd>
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
          <Button type="submit">{messages.review}</Button>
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
              onClick={() => onReload(savedId ?? hospital?.hospital_id ?? null)}
            >
              {messages.reload}
            </Button>
          )}
        </div>
      ) : null}
      {canDelete && hospital !== null ? (
        <StaffDeleteControl
          kind="hospital"
          hospitalId={hospital.hospital_id}
          recordId={hospital.hospital_id}
          expectedRevision={hospital.revision}
          disabled={busy || blocked || review !== null}
          onActiveChange={setDeleteActive}
          onDeleted={() => onReload(null)}
          onReload={() => onReload(hospital.hospital_id)}
          onCheckState={onCheckState}
        />
      ) : null}
    </form>
  );
}
