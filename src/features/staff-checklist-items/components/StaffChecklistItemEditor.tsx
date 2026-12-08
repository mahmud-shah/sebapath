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
import { getStaffChecklistItemEditorMessages } from '@/shared/i18n/get-staff-checklist-item-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

import { sendStaffChecklistItemChange } from '../services/send-staff-checklist-item-change';
import type { StaffChecklistItem, StaffChecklistItemChange } from '../types/staff-checklist-item';
import type { StaffChecklistItemSaveResult } from '../types/staff-checklist-item-save-result';
import { staffChecklistItemChangeSchema } from '../utils/staff-checklist-item.schema';
import styles from './StaffChecklistItemEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  item: StaffChecklistItem | null;
  onCancel: () => void;
  onReload: (recordId: string | null) => void;
  onCheckState: () => void;
}>;

type Field = 'slug' | 'nameBn' | 'nameEn' | 'descriptionBn' | 'descriptionEn';

const fieldOrder: readonly Field[] = ['slug', 'nameBn', 'nameEn', 'descriptionBn', 'descriptionEn'];

function toField(path: PropertyKey | undefined): Field | null {
  return fieldOrder.find((field) => field === path) ?? null;
}

function optionalText(value: string): string | null {
  return value.trim() === '' ? null : value;
}

export function StaffChecklistItemEditor(props: Props) {
  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.item?.item_id ?? 'new'}:${
        props.item?.revision ?? 'new'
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

function EditorContent({ hospitalId, canDelete, item, onCancel, onReload, onCheckState }: Props) {
  const { locale } = usePreferences();
  const messages = getStaffChecklistItemEditorMessages(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [slug, setSlug] = useState(item?.slug ?? '');
  const [nameBn, setNameBn] = useState(item?.name_bn ?? '');
  const [nameEn, setNameEn] = useState(item?.name_en ?? '');
  const [descriptionBn, setDescriptionBn] = useState(item?.description_bn ?? '');
  const [descriptionEn, setDescriptionEn] = useState(item?.description_en ?? '');
  const [isActive, setIsActive] = useState(item?.is_active ?? true);
  const [errors, setErrors] = useState<Partial<Record<Field, boolean>>>({});
  const [review, setReview] = useState<StaffChecklistItemChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<StaffChecklistItemSaveResult['status'] | null>(null);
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

    if (item !== null && item.hospital_id !== hospitalId) {
      setOutcome('hospital-not-found');
      return;
    }

    const parsed = staffChecklistItemChangeSchema.safeParse({
      hospitalId,
      itemId: item?.item_id ?? null,
      slug,
      nameBn,
      nameEn,
      descriptionBn: optionalText(descriptionBn),
      descriptionEn: optionalText(descriptionEn),
      isActive,
      expectedRevision: item?.revision ?? null,
    });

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

    let result: StaffChecklistItemSaveResult;

    try {
      result = await sendStaffChecklistItemChange(review);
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
      setSavedId(result.data.item_id);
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
        {item === null ? messages.create : messages.edit}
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

        <p className={styles.hint}>{messages.descriptionHint}</p>

        <TextArea
          id={`${id}-description-bn`}
          name="descriptionBn"
          label={messages.descriptionBn}
          value={descriptionBn}
          onChange={(event) => setDescriptionBn(event.target.value)}
          lang="bn"
          rows={3}
          {...(errors.descriptionBn ? { error: messages.descriptionError } : {})}
        />

        <TextArea
          id={`${id}-description-en`}
          name="descriptionEn"
          label={messages.descriptionEn}
          value={descriptionEn}
          onChange={(event) => setDescriptionEn(event.target.value)}
          lang="en"
          rows={3}
          {...(errors.descriptionEn ? { error: messages.descriptionError } : {})}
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
            <dt>{messages.descriptionBn}</dt>
            <dd lang="bn" className={styles.multiline}>
              {review.descriptionBn ?? messages.notProvided}
            </dd>
            <dt>{messages.descriptionEn}</dt>
            <dd lang="en" className={styles.multiline}>
              {review.descriptionEn ?? messages.notProvided}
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
            <Button variant="secondary" onClick={() => onReload(savedId ?? item?.item_id ?? null)}>
              {messages.reload}
            </Button>
          )}
        </div>
      ) : null}
      {canDelete && item !== null ? (
        <StaffDeleteControl
          kind="checklist-item"
          hospitalId={hospitalId}
          recordId={item.item_id}
          expectedRevision={item.revision}
          disabled={busy || blocked || review !== null}
          onActiveChange={setDeleteActive}
          onDeleted={() => onReload(null)}
          onReload={() => onReload(item.item_id)}
          onCheckState={onCheckState}
        />
      ) : null}
    </form>
  );
}
