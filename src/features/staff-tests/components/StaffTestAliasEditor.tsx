'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { getStaffTestAliasEditorMessages } from '@/shared/i18n/get-staff-test-alias-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';

import { fetchStaffTestAliases } from '../services/fetch-staff-test-aliases';
import { sendStaffTestAliasesChange } from '../services/send-staff-test-aliases-change';
import type { StaffTest } from '../types/staff-test';
import type {
  StaffTestAlias,
  StaffTestAliasesChange,
  StaffTestAliasesResult,
  StaffTestAliasesSaveResult,
} from '../types/staff-test-aliases';
import {
  staffTestAliasesChangeSchema,
  testAliasKey,
  testAliasLimits,
} from '../utils/staff-test-aliases.schema';
import styles from './StaffTestAliasEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  test: StaffTest;
  onClose: () => void;
  onReloadTests: () => void;
  onCheckState: () => void;
}>;

type Language = StaffTestAlias['language'];
type Row = Readonly<{ key: number; alias: string; language: Language }>;
type RowError = 'field' | 'duplicate';

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'resolved'; aliases: readonly StaffTestAlias[] }>
  | Readonly<{ status: Exclude<StaffTestAliasesResult['status'], 'resolved'> }>;

type Outcome = Exclude<StaffTestAliasesSaveResult['status'], 'saved'> | 'saved' | 'no-changes';

const languages: readonly Language[] = ['bn', 'en', 'banglish'];

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
  'hospital-not-found',
]);

function toRows(aliases: readonly StaffTestAlias[], nextKey: { current: number }): Row[] {
  return aliases.map((item) => ({
    key: nextKey.current++,
    alias: item.alias,
    language: item.language,
  }));
}

function toLanguage(value: string): Language {
  return value === 'en' || value === 'banglish' ? value : 'bn';
}

export function StaffTestAliasEditor(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.test.test_id}:${attempt}`}
      {...props}
      onReloadAliases={() => setAttempt((value) => value + 1)}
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
  onReloadAliases,
}: Props & Readonly<{ onReloadAliases: () => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffTestAliasEditorMessages(locale);
  const number = new Intl.NumberFormat(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const nextKey = useRef(0);
  const focusKey = useRef<number | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [errors, setErrors] = useState<ReadonlyMap<number, RowError>>(new Map());
  const [review, setReview] = useState<StaffTestAliasesChange | null>(null);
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
      let result: StaffTestAliasesResult;

      try {
        result = await fetchStaffTestAliases(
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
        setRows(toRows(result.data.aliases, nextKey));
        setLoadState({ status: 'resolved', aliases: result.data.aliases });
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
    if (focusKey.current !== null) {
      form.current?.querySelector<HTMLElement>(`[name="alias-${focusKey.current}"]`)?.focus();
      focusKey.current = null;
    }
  }, [rows]);

  useEffect(() => {
    if (review !== null) {
      confirmButton.current?.focus();
    }
  }, [review]);

  const loaded = loadState.status === 'resolved' ? loadState.aliases : [];
  const blocked =
    outcome !== null &&
    (outcome === 'conflict' ||
      outcome === 'outcome-unknown' ||
      outcome === 'test-not-found' ||
      accessStatuses.has(outcome));
  const full = rows.length >= testAliasLimits.maxAliases;

  function update(key: number, patch: Partial<Omit<Row, 'key'>>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function add() {
    const key = nextKey.current++;
    focusKey.current = key;
    setRows((current) => [...current, { key, alias: '', language: 'bn' }]);
  }

  function remove(key: number) {
    setRows((current) => current.filter((row) => row.key !== key));
    setErrors((current) => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
  }

  function languageLabel(language: Language) {
    return messages[language];
  }

  function rowLabel(index: number) {
    return `${messages.name} ${number.format(index + 1)}`;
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

    const nextErrors = new Map<number, RowError>();
    const keys = new Set<string>();

    for (const row of rows) {
      const length = Array.from(row.alias.replace(/^ +| +$/g, '')).length;
      const key = testAliasKey(row.alias);

      if (length === 0 || length > testAliasLimits.maxLength) {
        nextErrors.set(row.key, 'field');
      } else if (keys.has(key)) {
        nextErrors.set(row.key, 'duplicate');
      }

      keys.add(key);
    }

    const parsed = staffTestAliasesChangeSchema.safeParse({
      hospitalId,
      testId: test.test_id,
      expectedAliases: loaded.map((item) => ({
        aliasId: item.alias_id,
        alias: item.alias,
        language: item.language,
      })),
      aliases: rows.map((row) => ({ alias: row.alias, language: row.language })),
    });

    setErrors(nextErrors);

    if (nextErrors.size > 0 || !parsed.success) {
      setOutcome('invalid');

      const first = rows.find((row) => nextErrors.has(row.key));

      if (first) {
        event.currentTarget.querySelector<HTMLElement>(`[name="alias-${first.key}"]`)?.focus();
      }

      return;
    }

    const unchanged =
      parsed.data.aliases.length === loaded.length &&
      parsed.data.aliases.every((item) =>
        loaded.some(
          (current) => current.alias === item.alias && current.language === item.language,
        ),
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

    let result: StaffTestAliasesSaveResult;

    try {
      result = await sendStaffTestAliasesChange(review);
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
      setLoadState({ status: 'resolved', aliases: result.data.aliases });
      setRows(toRows(result.data.aliases, nextKey));
      setOutcome('saved');
    } else {
      setOutcome(result.status);
    }
  }

  const removed =
    review === null
      ? []
      : loaded.filter(
          (item) =>
            !review.aliases.some((next) => testAliasKey(next.alias) === testAliasKey(item.alias)),
        );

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
            <Button variant="secondary" onClick={onReloadAliases}>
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
              {number.format(testAliasLimits.maxAliases)}
            </legend>

            {rows.length === 0 ? <p className={styles.hint}>{messages.empty}</p> : null}

            {rows.map((row, index) => {
              const error = errors.get(row.key);

              return (
                <div key={row.key} className={styles.row}>
                  <Input
                    id={`${id}-alias-${row.key}`}
                    name={`alias-${row.key}`}
                    label={rowLabel(index)}
                    value={row.alias}
                    onChange={(event) => update(row.key, { alias: event.target.value })}
                    lang={row.language === 'bn' ? 'bn' : 'en'}
                    autoCapitalize="none"
                    spellCheck={false}
                    {...(error
                      ? {
                          error:
                            error === 'duplicate' ? messages.duplicateError : messages.fieldError,
                        }
                      : {})}
                  />

                  <Select
                    id={`${id}-language-${row.key}`}
                    label={`${messages.language}, ${rowLabel(index)}`}
                    value={row.language}
                    onChange={(event) =>
                      update(row.key, { language: toLanguage(event.target.value) })
                    }
                  >
                    {languages.map((language) => (
                      <option key={language} value={language}>
                        {languageLabel(language)}
                      </option>
                    ))}
                  </Select>

                  <div className={styles.remove}>
                    <Button
                      variant="secondary"
                      aria-label={`${messages.remove}: ${rowLabel(index)}`}
                      onClick={() => remove(row.key)}
                    >
                      {messages.remove}
                    </Button>
                  </div>
                </div>
              );
            })}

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

              <p className={styles.label}>{messages.savedList}</p>
              {review.aliases.length === 0 ? (
                <p>{messages.noNames}</p>
              ) : (
                <ul className={styles.summary}>
                  {review.aliases.map((item) => (
                    <li key={testAliasKey(item.alias)}>
                      <span lang={item.language === 'bn' ? 'bn' : 'en'}>{item.alias}</span> ·{' '}
                      {languageLabel(item.language)}
                    </li>
                  ))}
                </ul>
              )}

              {removed.length > 0 ? (
                <>
                  <p className={styles.label}>{messages.removed}</p>
                  <ul className={styles.summary}>
                    {removed.map((item) => (
                      <li key={item.alias_id}>
                        <span lang={item.language === 'bn' ? 'bn' : 'en'}>{item.alias}</span> ·{' '}
                        {languageLabel(item.language)}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}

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
                  <Button variant="secondary" onClick={onReloadAliases}>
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
