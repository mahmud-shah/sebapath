'use client';

import {
  Fragment,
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
import { fetchStaffRooms } from '@/features/staff-rooms/services/fetch-staff-rooms';
import type { StaffRoom } from '@/features/staff-rooms/types/staff-room';
import { appConfig } from '@/shared/config/app';
import { paymentsConfig } from '@/shared/config/payments';
import { getStaffTestEditorMessages } from '@/shared/i18n/get-staff-test-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';

import { sendStaffTestChange } from '../services/send-staff-test-change';
import type { StaffTest, StaffTestChange } from '../types/staff-test';
import type { StaffTestSaveResult } from '../types/staff-test-save-result';
import {
  buildStaffTestChange,
  getStaffTestFormValues,
  type StaffTestFormValues,
} from '../utils/build-staff-test-change';
import { staffTestChangeSchema } from '../utils/staff-test.schema';
import styles from './StaffTestEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  test: StaffTest | null;
  onCancel: () => void;
  onReload: (recordId: string | null) => void;
  onCheckState: () => void;
}>;

type Field = Exclude<keyof StaffTestFormValues, 'isActive'>;
type RequirementField = 'fastingRequired' | 'tokenRequired' | 'appointmentRequired';

type OptionsState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{
      status: 'resolved';
      departments: readonly StaffDepartment[];
      rooms: readonly StaffRoom[];
    }>
  | Readonly<{ status: 'failed' }>;

const fieldOrder: readonly Field[] = [
  'slug',
  'nameBn',
  'nameEn',
  'departmentId',
  'explanationBn',
  'explanationEn',
  'roomId',
  'paymentRoomId',
  'operatingHoursBn',
  'operatingHoursEn',
  'sampleCollectionHoursBn',
  'sampleCollectionHoursEn',
  'reportDeliveryBn',
  'reportDeliveryEn',
  'fastingRequired',
  'tokenRequired',
  'appointmentRequired',
  'costType',
  'costAmount',
  'priceSource',
  'priceVerified',
];

const requirementFields: readonly RequirementField[] = [
  'fastingRequired',
  'tokenRequired',
  'appointmentRequired',
];

function toField(path: PropertyKey | undefined): Field | null {
  return fieldOrder.find((field) => field === path) ?? null;
}

export function StaffTestEditor(props: Props) {
  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.test?.test_id ?? 'new'}:${
        props.test?.revision ?? 'new'
      }`}
      {...props}
    />
  );
}

function TextArea({
  id,
  label,
  hint,
  error,
  ...props
}: Omit<ComponentPropsWithoutRef<'textarea'>, 'id'> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>

      {hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}

      <textarea
        {...props}
        id={id}
        className={styles.textarea}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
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
  test,
  onCancel,
  onReload,
  onCheckState,
}: Props) {
  const { locale } = usePreferences();
  const messages = getStaffTestEditorMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [values, setValues] = useState<StaffTestFormValues>(() => getStaffTestFormValues(test));
  const [errors, setErrors] = useState<Partial<Record<Field, boolean>>>({});
  const [review, setReview] = useState<StaffTestChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<StaffTestSaveResult['status'] | null>(null);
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
        const [departmentsResult, roomsResult] = await Promise.all([
          fetchStaffDepartments(userId, { hospitalId }, controller.signal),
          fetchStaffRooms(userId, { hospitalId }, controller.signal),
        ]);

        nextState =
          departmentsResult.status === 'resolved' && roomsResult.status === 'resolved'
            ? {
                status: 'resolved',
                departments: departmentsResult.data.departments,
                rooms: roomsResult.data.rooms,
              }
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

  const departments = optionsState.status === 'resolved' ? optionsState.departments : [];
  const rooms = optionsState.status === 'resolved' ? optionsState.rooms : [];
  const canSave = optionsState.status === 'resolved';
  const hasAmount = values.costType === 'subsidized' || values.costType === 'paid';

  function update<K extends keyof StaffTestFormValues>(field: K, value: StaffTestFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function fieldError(field: Field) {
    return errors[field] ? { error: messages.fieldError } : {};
  }

  function localName(item: Readonly<{ name_bn: string; name_en: string }>) {
    return locale === 'bn' ? item.name_bn : item.name_en;
  }

  function departmentName(departmentId: string) {
    const department = departments.find((item) => item.department_id === departmentId);
    return department ? localName(department) : messages.notProvided;
  }

  function roomName(roomId: string | null) {
    const room = rooms.find((item) => item.room_id === roomId);
    return room ? `${localName(room)}, ${room.room_number}` : messages.noRoom;
  }

  function requirementLabel(value: boolean | null) {
    return value === null ? messages.unknown : value ? messages.yes : messages.no;
  }

  function describePrice(change: StaffTestChange) {
    if (change.costType === null) {
      return messages.noCostType;
    }

    if (change.costType === 'free') {
      return messages.free;
    }

    const amount =
      change.costAmount === null
        ? messages.notProvided
        : new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: paymentsConfig.currency,
            maximumFractionDigits: paymentsConfig.maximumFractionDigits,
          }).format(change.costAmount);

    return `${messages[change.costType]}, ${amount}`;
  }

  function describeVerification(change: StaffTestChange) {
    if (change.priceVerified) {
      return messages.verifiedNow;
    }

    if (test === null || test.price_verified_at === null) {
      return messages.notVerified;
    }

    const unchanged =
      test.cost_type === change.costType &&
      test.cost_amount === change.costAmount &&
      test.price_source === change.priceSource;

    if (!unchanged) {
      return messages.verificationRemoved;
    }

    const date = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeZone: appConfig.timezone,
    }).format(new Date(test.price_verified_at));

    return `${messages.verificationKept} ${date}`;
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || busy || blocked || review !== null || deleteActive || !canSave) {
      return;
    }

    if (test !== null && test.hospital_id !== hospitalId) {
      setOutcome('hospital-not-found');
      return;
    }

    const parsed = staffTestChangeSchema.safeParse(buildStaffTestChange(hospitalId, test, values));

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

    let result: StaffTestSaveResult;

    try {
      result = await sendStaffTestChange(review);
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
      setSavedId(result.data.test_id);
    }
  }

  function textPair(field: 'operatingHours' | 'sampleCollectionHours' | 'reportDelivery') {
    const bn = `${field}Bn` as const;
    const en = `${field}En` as const;

    return (
      <>
        <Input
          id={`${id}-${bn}`}
          name={bn}
          label={messages[bn]}
          value={values[bn]}
          onChange={(event) => update(bn, event.target.value)}
          lang="bn"
          {...fieldError(bn)}
        />

        <Input
          id={`${id}-${en}`}
          name={en}
          label={messages[en]}
          value={values[en]}
          onChange={(event) => update(en, event.target.value)}
          lang="en"
          {...fieldError(en)}
        />
      </>
    );
  }

  function roomSelect(field: 'roomId' | 'paymentRoomId', label: string) {
    return (
      <Select
        id={`${id}-${field}`}
        name={field}
        label={label}
        value={values[field]}
        onChange={(event) => update(field, event.target.value)}
        disabled={!canSave}
        aria-invalid={errors[field] ? true : undefined}
      >
        <option value="">{messages.noRoom}</option>
        {rooms.map((room) => (
          <option key={room.room_id} value={room.room_id}>
            {localName(room)}, {room.room_number}
            {room.is_active ? '' : ` ${messages.inactiveOption}`}
          </option>
        ))}
      </Select>
    );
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
        {test === null ? messages.create : messages.edit}
      </h5>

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

      <fieldset
        className={styles.fields}
        disabled={busy || blocked || review !== null || deleteActive}
      >
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{messages.basics}</legend>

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
              required
              aria-invalid={errors.departmentId ? true : undefined}
              aria-describedby={errors.departmentId ? `${id}-department-error` : undefined}
            >
              <option value="">{messages.chooseDepartment}</option>
              {departments.map((department) => (
                <option key={department.department_id} value={department.department_id}>
                  {localName(department)}
                  {department.is_active ? '' : ` ${messages.inactiveOption}`}
                </option>
              ))}
            </Select>

            {errors.departmentId ? (
              <p id={`${id}-department-error`} className={styles.error}>
                {messages.fieldError}
              </p>
            ) : null}
          </div>

          <TextArea
            id={`${id}-explanation-bn`}
            name="explanationBn"
            label={messages.explanationBn}
            hint={messages.explanationHint}
            value={values.explanationBn}
            onChange={(event) => update('explanationBn', event.target.value)}
            lang="bn"
            rows={4}
            required
            {...fieldError('explanationBn')}
          />

          <TextArea
            id={`${id}-explanation-en`}
            name="explanationEn"
            label={messages.explanationEn}
            value={values.explanationEn}
            onChange={(event) => update('explanationEn', event.target.value)}
            lang="en"
            rows={4}
            required
            {...fieldError('explanationEn')}
          />
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>{messages.places}</legend>
          {roomSelect('roomId', messages.room)}
          {roomSelect('paymentRoomId', messages.paymentRoom)}
        </fieldset>

        <fieldset className={styles.group} aria-describedby={`${id}-timings-hint`}>
          <legend className={styles.legend}>{messages.timings}</legend>

          <p id={`${id}-timings-hint`} className={styles.hint}>
            {messages.timingsHint}
          </p>

          {textPair('operatingHours')}
          {textPair('sampleCollectionHours')}
          {textPair('reportDelivery')}
        </fieldset>

        <fieldset className={styles.group} aria-describedby={`${id}-requirements-hint`}>
          <legend className={styles.legend}>{messages.requirements}</legend>

          <p id={`${id}-requirements-hint`} className={styles.hint}>
            {messages.requirementsHint}
          </p>

          {requirementFields.map((field) => (
            <Select
              key={field}
              id={`${id}-${field}`}
              name={field}
              label={messages[field]}
              value={values[field]}
              onChange={(event) => {
                const value = event.target.value;
                update(field, value === 'yes' || value === 'no' ? value : '');
              }}
            >
              <option value="">{messages.unknown}</option>
              <option value="yes">{messages.yes}</option>
              <option value="no">{messages.no}</option>
            </Select>
          ))}
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>{messages.price}</legend>

          <Select
            id={`${id}-cost-type`}
            name="costType"
            label={messages.costType}
            value={values.costType}
            onChange={(event) => {
              const value = event.target.value;
              update(
                'costType',
                value === 'free' || value === 'subsidized' || value === 'paid' ? value : '',
              );
            }}
            aria-invalid={errors.costType ? true : undefined}
          >
            <option value="">{messages.noCostType}</option>
            <option value="free">{messages.free}</option>
            <option value="subsidized">{messages.subsidized}</option>
            <option value="paid">{messages.paid}</option>
          </Select>

          {hasAmount ? (
            <Input
              id={`${id}-cost-amount`}
              name="costAmount"
              label={messages.costAmount}
              hint={messages.costAmountHint}
              value={values.costAmount}
              onChange={(event) => update('costAmount', event.target.value)}
              inputMode="decimal"
              {...fieldError('costAmount')}
            />
          ) : null}

          {values.costType !== '' ? (
            <>
              <Input
                id={`${id}-price-source`}
                name="priceSource"
                label={messages.priceSource}
                hint={messages.priceSourceHint}
                value={values.priceSource}
                onChange={(event) => update('priceSource', event.target.value)}
                {...fieldError('priceSource')}
              />

              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  name="priceVerified"
                  checked={values.priceVerified}
                  onChange={(event) => update('priceVerified', event.target.checked)}
                  aria-invalid={errors.priceVerified ? true : undefined}
                  aria-describedby={`${id}-price-confirm-hint`}
                />
                <span>{messages.priceConfirm}</span>
              </label>

              <p
                id={`${id}-price-confirm-hint`}
                className={errors.priceVerified ? styles.error : styles.hint}
              >
                {errors.priceVerified ? messages.priceConfirmError : messages.priceConfirmHint}
              </p>
            </>
          ) : null}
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
            <dt>{messages.explanationBn}</dt>
            <dd lang="bn" className={styles.multiline}>
              {review.explanationBn}
            </dd>
            <dt>{messages.explanationEn}</dt>
            <dd lang="en" className={styles.multiline}>
              {review.explanationEn}
            </dd>
            <dt>{messages.room}</dt>
            <dd>{roomName(review.roomId)}</dd>
            <dt>{messages.paymentRoom}</dt>
            <dd>{roomName(review.paymentRoomId)}</dd>
            <dt>{messages.operatingHoursBn}</dt>
            <dd lang="bn">{review.operatingHoursBn ?? messages.notProvided}</dd>
            <dt>{messages.operatingHoursEn}</dt>
            <dd lang="en">{review.operatingHoursEn ?? messages.notProvided}</dd>
            <dt>{messages.sampleCollectionHoursBn}</dt>
            <dd lang="bn">{review.sampleCollectionHoursBn ?? messages.notProvided}</dd>
            <dt>{messages.sampleCollectionHoursEn}</dt>
            <dd lang="en">{review.sampleCollectionHoursEn ?? messages.notProvided}</dd>
            <dt>{messages.reportDeliveryBn}</dt>
            <dd lang="bn">{review.reportDeliveryBn ?? messages.notProvided}</dd>
            <dt>{messages.reportDeliveryEn}</dt>
            <dd lang="en">{review.reportDeliveryEn ?? messages.notProvided}</dd>
            {requirementFields.map((field) => (
              <Fragment key={field}>
                <dt>{messages[field]}</dt>
                <dd>{requirementLabel(review[field])}</dd>
              </Fragment>
            ))}
            <dt>{messages.price}</dt>
            <dd>{describePrice(review)}</dd>
            <dt>{messages.priceSource}</dt>
            <dd>{review.priceSource ?? messages.notProvided}</dd>
            <dt>{messages.priceVerification}</dt>
            <dd>{describeVerification(review)}</dd>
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
            <Button variant="secondary" onClick={() => onReload(savedId ?? test?.test_id ?? null)}>
              {messages.reload}
            </Button>
          )}
        </div>
      ) : null}
      {canDelete && test !== null ? (
        <StaffDeleteControl
          kind="test"
          hospitalId={hospitalId}
          recordId={test.test_id}
          expectedRevision={test.revision}
          disabled={busy || blocked || review !== null}
          onActiveChange={setDeleteActive}
          onDeleted={() => onReload(null)}
          onReload={() => onReload(test.test_id)}
          onCheckState={onCheckState}
        />
      ) : null}
    </form>
  );
}
