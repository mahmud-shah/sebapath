'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { StaffDeleteControl } from '@/features/staff-deletion/components/StaffDeleteControl';
import { getStaffDepartmentEditorMessages } from '@/shared/i18n/get-staff-department-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

import { sendStaffDepartmentChange } from '../services/send-staff-department-change';
import type { StaffDepartment, StaffDepartmentChange } from '../types/staff-department';
import type { StaffDepartmentSaveResult } from '../types/staff-department-save-result';
import { staffDepartmentChangeSchema } from '../utils/staff-department.schema';
import styles from './StaffDepartmentEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  department: StaffDepartment | null;
  onCancel: () => void;
  onReload: (recordId: string | null) => void;
  onCheckState: () => void;
}>;

type Field = 'slug' | 'nameBn' | 'nameEn';

export function StaffDepartmentEditor(props: Props) {
  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.department?.department_id ?? 'new'}:${
        props.department?.revision ?? 'new'
      }`}
      {...props}
    />
  );
}

function EditorContent({
  hospitalId,
  canDelete,
  department,
  onCancel,
  onReload,
  onCheckState,
}: Props) {
  const { locale } = usePreferences();
  const messages = getStaffDepartmentEditorMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [slug, setSlug] = useState(department?.slug ?? '');
  const [nameBn, setNameBn] = useState(department?.name_bn ?? '');
  const [nameEn, setNameEn] = useState(department?.name_en ?? '');
  const [isActive, setIsActive] = useState(department?.is_active ?? true);
  const [errors, setErrors] = useState<Partial<Record<Field, boolean>>>({});
  const [review, setReview] = useState<StaffDepartmentChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<StaffDepartmentSaveResult['status'] | null>(null);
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

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || busy || blocked || review !== null || deleteActive) {
      return;
    }

    if (department !== null && department.hospital_id !== hospitalId) {
      setOutcome('hospital-not-found');
      return;
    }

    const parsed = staffDepartmentChangeSchema.safeParse({
      hospitalId,
      departmentId: department?.department_id ?? null,
      slug,
      nameBn,
      nameEn,
      isActive,
      expectedRevision: department?.revision ?? null,
    });

    if (!parsed.success) {
      const nextErrors: Partial<Record<Field, boolean>> = {};

      for (const issue of parsed.error.issues) {
        const field = issue.path[0];

        if (field === 'slug' || field === 'nameBn' || field === 'nameEn') {
          nextErrors[field] = true;
        }
      }

      setErrors(nextErrors);
      setOutcome('invalid');

      const firstField = (['slug', 'nameBn', 'nameEn'] as const).find((field) => nextErrors[field]);

      if (firstField) {
        event.currentTarget.querySelector<HTMLInputElement>(`[name="${firstField}"]`)?.focus();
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

    let result: StaffDepartmentSaveResult;

    try {
      result = await sendStaffDepartmentChange(review);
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
      setSavedId(result.data.department_id);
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
        {department === null ? messages.create : messages.edit}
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
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          required
          {...(errors.slug ? { error: messages.fieldError } : {})}
        />

        <Input
          id={`${id}-name-bn`}
          name="nameBn"
          label={messages.nameBn}
          value={nameBn}
          onChange={(event) => setNameBn(event.target.value)}
          lang="bn"
          required
          {...(errors.nameBn ? { error: messages.fieldError } : {})}
        />

        <Input
          id={`${id}-name-en`}
          name="nameEn"
          label={messages.nameEn}
          value={nameEn}
          onChange={(event) => setNameEn(event.target.value)}
          lang="en"
          required
          {...(errors.nameEn ? { error: messages.fieldError } : {})}
        />

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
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
            <dt>{messages.slug}</dt>
            <dd>{review.slug}</dd>
            <dt>{messages.nameBn}</dt>
            <dd lang="bn">{review.nameBn}</dd>
            <dt>{messages.nameEn}</dt>
            <dd lang="en">{review.nameEn}</dd>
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
              onClick={() => onReload(savedId ?? department?.department_id ?? null)}
            >
              {messages.reload}
            </Button>
          )}
        </div>
      ) : null}
      {canDelete && department !== null ? (
        <StaffDeleteControl
          kind="department"
          hospitalId={hospitalId}
          recordId={department.department_id}
          expectedRevision={department.revision}
          disabled={busy || blocked || review !== null}
          onActiveChange={setDeleteActive}
          onDeleted={() => onReload(null)}
          onReload={() => onReload(department.department_id)}
          onCheckState={onCheckState}
        />
      ) : null}
    </form>
  );
}
