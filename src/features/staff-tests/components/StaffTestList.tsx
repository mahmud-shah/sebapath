'use client';

import { useEffect, useId, useState } from 'react';

import { paymentsConfig } from '@/shared/config/payments';
import { useRevealRecord } from '@/shared/hooks/use-reveal-record';
import { getStaffTestAliasEditorMessages } from '@/shared/i18n/get-staff-test-alias-editor-messages';
import { getStaffTestChecklistItemEditorMessages } from '@/shared/i18n/get-staff-test-checklist-item-editor-messages';
import { getStaffTestEditorMessages } from '@/shared/i18n/get-staff-test-editor-messages';
import { getStaffTestPreparationEditorMessages } from '@/shared/i18n/get-staff-test-preparation-editor-messages';
import { getStaffTestsMessages } from '@/shared/i18n/get-staff-tests-messages';
import type { Locale } from '@/shared/i18n/types';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';

import { fetchStaffTests } from '../services/fetch-staff-tests';
import type { StaffTest } from '../types/staff-test';
import type { StaffTestsResult } from '../types/staff-tests-result';
import { StaffTestAliasEditor } from './StaffTestAliasEditor';
import { StaffTestChecklistItemEditor } from './StaffTestChecklistItemEditor';
import { StaffTestEditor } from './StaffTestEditor';
import { StaffTestPreparationEditor } from './StaffTestPreparationEditor';
import styles from './StaffTestList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  canDelete: boolean;
  onCheckState: () => void;
}>;

type ListState = StaffTestsResult | Readonly<{ status: 'loading' }>;

function describePrice(test: StaffTest, locale: Locale) {
  const messages = getStaffTestsMessages(locale);

  if (test.cost_type === null) {
    return messages.noPrice;
  }

  if (test.cost_type === 'free') {
    return messages.free;
  }

  const amount =
    test.cost_amount === null
      ? messages.noAmount
      : new Intl.NumberFormat(locale, {
          style: 'currency',
          currency: paymentsConfig.currency,
          maximumFractionDigits: paymentsConfig.maximumFractionDigits,
        }).format(test.cost_amount);

  return `${messages[test.cost_type]}, ${amount}`;
}

export function StaffTestList(props: Props) {
  const [reload, setReload] = useState<Readonly<{ attempt: number; revealId: string | null }>>({
    attempt: 0,
    revealId: null,
  });

  return (
    <StaffTestListContent
      key={`${props.userId}:${props.hospitalId}:${reload.attempt}`}
      {...props}
      revealId={reload.revealId}
      onReload={(revealId) => setReload((current) => ({ attempt: current.attempt + 1, revealId }))}
    />
  );
}

function StaffTestListContent({
  userId,
  hospitalId,
  canDelete,
  onCheckState,
  revealId,
  onReload,
}: Props & Readonly<{ revealId: string | null; onReload: (revealId: string | null) => void }>) {
  const { locale } = usePreferences();
  const messages = getStaffTestsMessages(locale);
  const editorMessages = getStaffTestEditorMessages(locale);
  const aliasMessages = getStaffTestAliasEditorMessages(locale);
  const preparationMessages = getStaffTestPreparationEditorMessages(locale);
  const checklistItemMessages = getStaffTestChecklistItemEditorMessages(locale);
  const headingId = useId();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const revealTarget = useRevealRecord(revealId, state.status === 'resolved');
  const [editing, setEditing] = useState<StaffTest | null | undefined>(undefined);
  const [aliasesFor, setAliasesFor] = useState<StaffTest | undefined>(undefined);
  const [preparationsFor, setPreparationsFor] = useState<StaffTest | undefined>(undefined);
  const [checklistItemsFor, setChecklistItemsFor] = useState<StaffTest | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffTestsResult;

      try {
        result = await fetchStaffTests(userId, { hospitalId }, controller.signal);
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

  const tests = state.status === 'resolved' ? state.data.tests : [];
  const browsing =
    editing === undefined &&
    aliasesFor === undefined &&
    preparationsFor === undefined &&
    checklistItemsFor === undefined;
  const feedback =
    state.status === 'resolved'
      ? tests.length === 0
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

      {browsing && state.status === 'resolved' ? (
        <Button variant="secondary" onClick={() => setEditing(null)}>
          {editorMessages.create}
        </Button>
      ) : null}

      {editing !== undefined && state.status === 'resolved' ? (
        <StaffTestEditor
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          test={editing}
          onCancel={() => setEditing(undefined)}
          onReload={onReload}
          onCheckState={onCheckState}
        />
      ) : null}

      {aliasesFor !== undefined && state.status === 'resolved' ? (
        <StaffTestAliasEditor
          userId={userId}
          hospitalId={hospitalId}
          test={aliasesFor}
          onClose={() => setAliasesFor(undefined)}
          onReloadTests={() => onReload(null)}
          onCheckState={onCheckState}
        />
      ) : null}

      {preparationsFor !== undefined && state.status === 'resolved' ? (
        <StaffTestPreparationEditor
          userId={userId}
          hospitalId={hospitalId}
          test={preparationsFor}
          onClose={() => setPreparationsFor(undefined)}
          onReloadTests={() => onReload(null)}
          onCheckState={onCheckState}
        />
      ) : null}

      {checklistItemsFor !== undefined && state.status === 'resolved' ? (
        <StaffTestChecklistItemEditor
          userId={userId}
          hospitalId={hospitalId}
          test={checklistItemsFor}
          onClose={() => setChecklistItemsFor(undefined)}
          onReloadTests={() => onReload(null)}
          onCheckState={onCheckState}
        />
      ) : null}

      {browsing && tests.length > 0 ? (
        <ul className={styles.list}>
          {tests.map((test) => (
            <li key={test.test_id} className={styles.test}>
              <p lang={locale} className={styles.name}>
                {locale === 'bn' ? test.name_bn : test.name_en}
              </p>

              <p lang={locale === 'bn' ? 'en' : 'bn'} className={styles.secondaryName}>
                {locale === 'bn' ? test.name_en : test.name_bn}
              </p>

              <p className={styles.price}>{describePrice(test, locale)}</p>

              <div className={styles.labels}>
                {test.cost_amount !== null ? (
                  <Badge tone={test.price_verified_at === null ? 'warning' : 'success'}>
                    {test.price_verified_at === null
                      ? messages.unverifiedPrice
                      : messages.verifiedPrice}
                  </Badge>
                ) : null}

                <Badge>{test.is_active ? messages.active : messages.inactive}</Badge>
              </div>

              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  aria-label={`${editorMessages.edit}: ${locale === 'bn' ? test.name_bn : test.name_en}`}
                  ref={revealTarget(test.test_id)}
                  onClick={() => setEditing(test)}
                >
                  {editorMessages.edit}
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`${aliasMessages.open}: ${locale === 'bn' ? test.name_bn : test.name_en}`}
                  onClick={() => setAliasesFor(test)}
                >
                  {aliasMessages.open}
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`${preparationMessages.open}: ${locale === 'bn' ? test.name_bn : test.name_en}`}
                  onClick={() => setPreparationsFor(test)}
                >
                  {preparationMessages.open}
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`${checklistItemMessages.open}: ${locale === 'bn' ? test.name_bn : test.name_en}`}
                  onClick={() => setChecklistItemsFor(test)}
                >
                  {checklistItemMessages.open}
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
