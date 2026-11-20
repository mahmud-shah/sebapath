'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { getStaffTestChecklistItemEditorMessages } from '@/shared/i18n/get-staff-test-checklist-item-editor-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffTestChecklistItems } from '../services/fetch-staff-test-checklist-items';
import { sendStaffTestChecklistItemsChange } from '../services/send-staff-test-checklist-items-change';
import type { StaffTest } from '../types/staff-test';
import type {
  StaffTestChecklistItem,
  StaffTestChecklistItemsChange,
  StaffTestChecklistItemsResult,
  StaffTestChecklistItemsSaveResult,
} from '../types/staff-test-checklist-items';
import {
  staffTestChecklistItemsChangeSchema,
  testChecklistItemLimits,
} from '../utils/staff-test-checklist-items.schema';
import styles from './StaffTestListEditor.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  test: StaffTest;
  onClose: () => void;
  onReloadTests: () => void;
  onCheckState: () => void;
}>;

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'resolved'; items: readonly StaffTestChecklistItem[] }>
  | Readonly<{ status: Exclude<StaffTestChecklistItemsResult['status'], 'resolved'> }>;

type Outcome =
  Exclude<StaffTestChecklistItemsSaveResult['status'], 'saved'> | 'saved' | 'no-changes';

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
  'hospital-not-found',
]);

const reloadStatuses: ReadonlySet<string> = new Set([
  'invalid',
  'conflict',
  'outcome-unknown',
  'checklist-item-not-found',
]);

function linkedIds(items: readonly StaffTestChecklistItem[]): ReadonlySet<string> {
  return new Set(items.filter((item) => item.linked).map((item) => item.item_id));
}

export function StaffTestChecklistItemEditor(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <EditorContent
      key={`${props.userId}:${props.hospitalId}:${props.test.test_id}:${attempt}`}
      {...props}
      onReloadItems={() => setAttempt((value) => value + 1)}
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
  onReloadItems,
}: Props & Readonly<{ onReloadItems: () => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffTestChecklistItemEditorMessages(locale);
  const number = new Intl.NumberFormat(locale);
  const id = useId();
  const mounted = useRef(false);
  const submitting = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [review, setReview] = useState<StaffTestChecklistItemsChange | null>(null);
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
      let result: StaffTestChecklistItemsResult;

      try {
        result = await fetchStaffTestChecklistItems(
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
        setSelected(linkedIds(result.data.items));
        setLoadState({ status: 'resolved', items: result.data.items });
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
    if (review !== null) {
      confirmButton.current?.focus();
    }
  }, [review]);

  const items = loadState.status === 'resolved' ? loadState.items : [];
  const blocked =
    outcome !== null &&
    (reloadStatuses.has(outcome) || outcome === 'test-not-found' || accessStatuses.has(outcome));
  const full = selected.size >= testChecklistItemLimits.maxLinkedItems;

  function itemName(item: StaffTestChecklistItem) {
    return locale === 'bn' ? item.name_bn : item.name_en;
  }

  function toggle(itemId: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);

      if (checked) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }

      return next;
    });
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

    const parsed = staffTestChecklistItemsChangeSchema.safeParse({
      hospitalId,
      testId: test.test_id,
      expectedItemIds: items.filter((item) => item.linked).map((item) => item.item_id),
      itemIds: items.filter((item) => selected.has(item.item_id)).map((item) => item.item_id),
    });

    if (!parsed.success) {
      setOutcome('invalid');
      return;
    }

    const current = linkedIds(items);
    const unchanged =
      parsed.data.itemIds.length === current.size &&
      parsed.data.itemIds.every((itemId) => current.has(itemId));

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

    let result: StaffTestChecklistItemsSaveResult;

    try {
      result = await sendStaffTestChecklistItemsChange(review);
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
      const saved = new Set(result.data.item_ids);

      setLoadState({
        status: 'resolved',
        items: items.map((item) => ({ ...item, linked: saved.has(item.item_id) })),
      });
      setOutcome('saved');
    } else {
      setOutcome(result.status);
    }
  }

  const kept = review === null ? [] : items.filter((item) => review.itemIds.includes(item.item_id));
  const removed =
    review === null
      ? []
      : items.filter((item) => item.linked && !review.itemIds.includes(item.item_id));

  const testName = locale === 'bn' ? test.name_bn : test.name_en;
  const loadFailed = loadState.status !== 'loading' && loadState.status !== 'resolved';

  function summary(list: readonly StaffTestChecklistItem[]) {
    return (
      <ul className={styles.summary}>
        {list.map((item) => (
          <li key={item.item_id}>
            <span lang={locale}>{itemName(item)}</span>
            {item.is_active ? null : <> · {messages.inactive}</>}
          </li>
        ))}
      </ul>
    );
  }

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
            <Button variant="secondary" onClick={onReloadItems}>
              {messages.retry}
            </Button>
          )}

          <Button variant="secondary" onClick={onClose}>
            {messages.close}
          </Button>
        </div>
      ) : null}

      {loadState.status === 'resolved' && items.length === 0 ? (
        <div className={styles.actions}>
          <p className={styles.hint}>{messages.empty}</p>
          <Button variant="secondary" onClick={onClose}>
            {messages.close}
          </Button>
        </div>
      ) : null}

      {loadState.status === 'resolved' && items.length > 0 ? (
        <form className={styles.form} onSubmit={prepare} noValidate aria-busy={busy}>
          <fieldset className={styles.fields} disabled={busy || blocked || review !== null}>
            <legend className={styles.count}>
              {messages.count}: {number.format(selected.size)}/
              {number.format(testChecklistItemLimits.maxLinkedItems)}
            </legend>

            <ul className={styles.options}>
              {items.map((item) => {
                const checked = selected.has(item.item_id);

                return (
                  <li key={item.item_id}>
                    <label className={styles.option}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && full}
                        onChange={(event) => toggle(item.item_id, event.target.checked)}
                      />
                      <span className={styles.optionText}>
                        <span lang={locale}>{itemName(item)}</span>
                        <span lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                          {locale === 'bn' ? item.name_en : item.name_bn}
                        </span>
                        {item.is_active ? null : (
                          <span className={styles.badge}>{messages.inactive}</span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>

            {full ? <p className={styles.hint}>{messages.limitReached}</p> : null}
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
              {kept.length === 0 ? <p>{messages.noItems}</p> : summary(kept)}

              {removed.length > 0 ? (
                <>
                  <p className={styles.label}>{messages.removed}</p>
                  {summary(removed)}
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
                  <Button variant="secondary" onClick={onReloadItems}>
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
