'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type FormEvent,
} from 'react';

import { getStaffTestPreparationEditorMessages } from '@/shared/i18n/get-staff-test-preparation-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffTestPreparations } from '../services/fetch-staff-test-preparations';
import { sendStaffTestPreparationsChange } from '../services/send-staff-test-preparations-change';
import type { StaffTest } from '../types/staff-test';
import type {
  StaffTestPreparation,
  StaffTestPreparationsChange,
  StaffTestPreparationsResult,
  StaffTestPreparationsSaveResult,
} from '../types/staff-test-preparations';
import {
  staffTestPreparationsChangeSchema,
  testPreparationLimits,
  trimInstruction,
} from '../utils/staff-test-preparations.schema';
import styles from './StaffTestListEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  test: StaffTest;
  onClose: () => void;
  onReloadTests: () => void;
  onCheckState: () => void;
}>;

type Row = Readonly<{ key: number; instructionBn: string; instructionEn: string }>;
type Field = 'instructionBn' | 'instructionEn';

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'resolved'; preparations: readonly StaffTestPreparation[] }>
  | Readonly<{ status: Exclude<StaffTestPreparationsResult['status'], 'resolved'> }>;

type Outcome = Exclude<StaffTestPreparationsSaveResult['status'], 'saved'> | 'saved' | 'no-changes';

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
  'hospital-not-found',
]);

function toRows(steps: readonly StaffTestPreparation[], nextKey: { current: number }): Row[] {
  return steps.map((step) => ({
    key: nextKey.current++,
    instructionBn: step.instruction_bn,
    instructionEn: step.instruction_en,
  }));
}

function isValidInstruction(value: string) {
  const length = Array.from(trimInstruction(value)).length;
  return length >= 1 && length <= testPreparationLimits.maxLength;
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
      <label htmlFor={id} className={styles.fieldLabel}>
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

export function StaffTestPreparationEditor(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.test.test_id}:${attempt}`}
      {...props}
      onReloadSteps={() => setAttempt((value) => value + 1)}
    />
  );
}

function EditorContent({
  userId,
  hospitalId,
  test,
  onClose,
  onReloadTests,
  onCheckState,
  onReloadSteps,
}: Props & Readonly<{ onReloadSteps: () => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffTestPreparationEditorMessages(locale);
  const number = new Intl.NumberFormat(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const nextKey = useRef(0);
  const focusTarget = useRef<readonly string[] | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [errors, setErrors] = useState<ReadonlySet<string>>(new Set());
  const [review, setReview] = useState<StaffTestPreparationsChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffTestPreparationsResult;

      try {
        result = await fetchStaffTestPreparations(
          userId,
          { hospitalId, testId: test.test_id },
          controller.signal,
        );
      } catch {
        result = { status: 'unavailable' };
      }

      if (!active || controller.signal.aborted) {
        return;
      }

      if (result.status === 'resolved') {
        setRows(toRows(result.data.preparations, nextKey));
        setLoadState({ status: 'resolved', preparations: result.data.preparations });
      } else {
        setLoadState({ status: result.status });
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, hospitalId, test.test_id]);

  useEffect(() => {
    const targets = focusTarget.current;

    if (targets === null) {
      return;
    }

    focusTarget.current = null;

    for (const target of targets) {
      const element = form.current?.querySelector<HTMLElement>(`[data-control="${target}"]`);

      if (element && !element.hasAttribute('disabled')) {
        element.focus();
        return;
      }
    }
  }, [rows]);

  useEffect(() => {
    if (review !== null) {
      confirmButton.current?.focus();
    }
  }, [review]);

  const loaded = loadState.status === 'resolved' ? loadState.preparations : [];
  const blocked =
    outcome !== null &&
    (outcome === 'conflict' ||
      outcome === 'outcome-unknown' ||
      outcome === 'test-not-found' ||
      accessStatuses.has(outcome));
  const full = rows.length >= testPreparationLimits.maxSteps;

  function errorKey(key: number, field: Field) {
    return `${field}-${key}`;
  }

  function update(key: number, field: Field, value: string) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  function add() {
    const key = nextKey.current++;
    focusTarget.current = [errorKey(key, 'instructionBn')];
    setRows((current) => [...current, { key, instructionBn: '', instructionEn: '' }]);
  }

  function move(key: number, offset: -1 | 1) {
    focusTarget.current = offset < 0 ? [`up-${key}`, `down-${key}`] : [`down-${key}`, `up-${key}`];
    setRows((current) => {
      const index = current.findIndex((row) => row.key === key);
      const target = index + offset;
      const row = current[index];
      const other = current[target];

      if (row === undefined || other === undefined) {
        return current;
      }

      const next = [...current];
      next[index] = other;
      next[target] = row;
      return next;
    });
  }

  function remove(key: number) {
    setRows((current) => current.filter((row) => row.key !== key));
    setErrors((current) => {
      const next = new Set(current);
      next.delete(errorKey(key, 'instructionBn'));
      next.delete(errorKey(key, 'instructionEn'));
      return next;
    });
  }

  function stepLabel(index: number) {
    return `${messages.step} ${number.format(index + 1)}`;
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      submitting.current ||
      busy ||
      blocked ||
      review !== null ||
      loadState.status !== 'resolved'
    ) {
      return;
    }

    const nextErrors = new Set<string>();

    for (const row of rows) {
      for (const field of ['instructionBn', 'instructionEn'] as const) {
        if (!isValidInstruction(row[field])) {
          nextErrors.add(errorKey(row.key, field));
        }
      }
    }

    const parsed = staffTestPreparationsChangeSchema.safeParse({
      hospitalId,
      testId: test.test_id,
      expectedPreparations: loaded.map((step) => ({
        preparationId: step.preparation_id,
        instructionBn: step.instruction_bn,
        instructionEn: step.instruction_en,
      })),
      preparations: rows.map((row) => ({
        instructionBn: row.instructionBn,
        instructionEn: row.instructionEn,
      })),
    });

    setErrors(nextErrors);

    if (nextErrors.size > 0 || !parsed.success) {
      setOutcome('invalid');

      const first = rows
        .flatMap((row) => [errorKey(row.key, 'instructionBn'), errorKey(row.key, 'instructionEn')])
        .find((key) => nextErrors.has(key));

      if (first) {
        event.currentTarget.querySelector<HTMLElement>(`[data-control="${first}"]`)?.focus();
      }

      return;
    }

    const unchanged =
      parsed.data.preparations.length === loaded.length &&
      parsed.data.preparations.every(
        (step, index) =>
          loaded[index]?.instruction_bn === step.instructionBn &&
          loaded[index]?.instruction_en === step.instructionEn,
      );

    if (unchanged) {
      setOutcome('no-changes');
      return;
    }

    setOutcome(null);
    setReview(parsed.data);
  }

  async function confirm() {
    if (review === null || submitting.current || blocked) {
      return;
    }

    submitting.current = true;
    setBusy(true);

    let result: StaffTestPreparationsSaveResult;

    try {
      result = await sendStaffTestPreparationsChange(review);
    } catch {
      result = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    submitting.current = false;
    setBusy(false);
    setReview(null);

    if (result.status === 'saved') {
      setLoadState({ status: 'resolved', preparations: result.data.preparations });
      setRows(toRows(result.data.preparations, nextKey));
      setOutcome('saved');
    } else {
      setOutcome(result.status);
    }
  }

  function stepList(steps: readonly { instructionBn: string; instructionEn: string }[]) {
    if (steps.length === 0) {
      return <p>{messages.noSteps}</p>;
    }

    return (
      <ol className={styles.summary}>
        {steps.map((step, index) => (
          <li key={index}>
            <span lang="bn">{step.instructionBn}</span>
            <br />
            <span lang="en">{step.instructionEn}</span>
          </li>
        ))}
      </ol>
    );
  }

  const testName = locale === 'bn' ? test.name_bn : test.name_en;
  const loadFailed = loadState.status !== 'loading' && loadState.status !== 'resolved';

  return (
    <section className={styles.editor} aria-labelledby={`${id}-heading`}>
      <h5 id={`${id}-heading`} className={styles.heading}>
        {messages.heading}: <span lang={locale}>{testName}</span>
      </h5>

      <p className={styles.hint}>{messages.hint}</p>

      {loadState.status === 'loading' ? (
        <p role="status" className={styles.hint}>
          {messages.loading}
        </p>
      ) : null}

      {loadFailed ? (
        <div className={styles.actions}>
          <p role="alert" className={styles.error}>
            {messages[loadState.status === 'invalid' ? 'unavailable' : loadState.status]}
          </p>

          {accessStatuses.has(loadState.status) ? (
            <Button variant="secondary" onClick={onCheckState}>
              {messages.checkAccess}
            </Button>
          ) : loadState.status === 'test-not-found' ? (
            <Button variant="secondary" onClick={onReloadTests}>
              {messages.reloadTests}
            </Button>
          ) : (
            <Button variant="secondary" onClick={onReloadSteps}>
              {messages.retry}
            </Button>
          )}

          <Button variant="secondary" onClick={onClose}>
            {messages.close}
          </Button>
        </div>
      ) : null}

      {loadState.status === 'resolved' ? (
        <form ref={form} className={styles.form} onSubmit={prepare} noValidate aria-busy={busy}>
          <fieldset className={styles.fields} disabled={busy || blocked || review !== null}>
            <legend className={styles.count}>
              {messages.count}: {number.format(rows.length)}/
              {number.format(testPreparationLimits.maxSteps)}
            </legend>

            {rows.length === 0 ? <p className={styles.hint}>{messages.empty}</p> : null}

            {rows.map((row, index) => (
              <fieldset key={row.key} className={styles.row}>
                <legend className={styles.count}>{stepLabel(index)}</legend>

                {(['instructionBn', 'instructionEn'] as const).map((field) => (
                  <TextArea
                    key={field}
                    id={`${id}-${errorKey(row.key, field)}`}
                    data-control={errorKey(row.key, field)}
                    label={`${messages[field]}, ${stepLabel(index)}`}
                    value={row[field]}
                    onChange={(event) => update(row.key, field, event.target.value)}
                    lang={field === 'instructionBn' ? 'bn' : 'en'}
                    rows={3}
                    {...(errors.has(errorKey(row.key, field))
                      ? { error: messages.fieldError }
                      : {})}
                  />
                ))}

                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    data-control={`up-${row.key}`}
                    aria-label={`${messages.moveUp}: ${stepLabel(index)}`}
                    disabled={index === 0}
                    onClick={() => move(row.key, -1)}
                  >
                    {messages.moveUp}
                  </Button>
                  <Button
                    variant="secondary"
                    data-control={`down-${row.key}`}
                    aria-label={`${messages.moveDown}: ${stepLabel(index)}`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(row.key, 1)}
                  >
                    {messages.moveDown}
                  </Button>
                  <Button
                    variant="secondary"
                    aria-label={`${messages.remove}: ${stepLabel(index)}`}
                    onClick={() => remove(row.key)}
                  >
                    {messages.remove}
                  </Button>
                </div>
              </fieldset>
            ))}

            <div className={styles.actions}>
              <Button variant="secondary" onClick={add} disabled={full}>
                {messages.add}
              </Button>
              {full ? <p className={styles.hint}>{messages.limitReached}</p> : null}
            </div>
          </fieldset>

          <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
            {busy
              ? messages.saving
              : outcome === null
                ? ''
                : messages[outcome === 'no-changes' ? 'noChanges' : outcome]}
          </p>

          {review !== null ? (
            <div className={styles.review}>
              <p className={styles.reviewTitle}>{messages.reviewTitle}</p>

              <p className={styles.label}>{messages.currentList}</p>
              {stepList(
                loaded.map((step) => ({
                  instructionBn: step.instruction_bn,
                  instructionEn: step.instruction_en,
                })),
              )}

              <p className={styles.label}>{messages.savedList}</p>
              {stepList(review.preparations)}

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

          {!busy && !blocked && review === null ? (
            <div className={styles.actions}>
              <Button type="submit">{messages.review}</Button>
              <Button variant="secondary" onClick={onClose}>
                {messages.close}
              </Button>
            </div>
          ) : null}

          {blocked ? (
            <div className={styles.actions}>
              {outcome !== null && accessStatuses.has(outcome) ? (
                <Button variant="secondary" onClick={onCheckState}>
                  {messages.checkAccess}
                </Button>
              ) : outcome === 'test-not-found' ? (
                <Button variant="secondary" onClick={onReloadTests}>
                  {messages.reloadTests}
                </Button>
              ) : (
                <>
                  <p className={styles.hint}>{messages.reloadHint}</p>
                  <Button variant="secondary" onClick={onReloadSteps}>
                    {messages.reload}
                  </Button>
                </>
              )}
              <Button variant="secondary" onClick={onClose}>
                {messages.close}
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
