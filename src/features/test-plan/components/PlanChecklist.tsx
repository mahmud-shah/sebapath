'use client';

import { useCallback, useId, useState } from 'react';

import { usePublicResource } from '@/shared/hooks/use-public-resource';
import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getPlanChecklistMessages } from '@/shared/i18n/get-plan-checklist-messages';
import type { Locale } from '@/shared/i18n/types';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

import { fetchPlanChecklist, type PlanChecklistResult } from '../services/fetch-plan-checklist';
import { combinePlanChecklist } from '../utils/combine-plan-checklist';
import styles from './PlanChecklist.module.css';

type PlanChecklistProps = Readonly<{
  hospitalId: string;
  testIds: readonly string[];
  locale: Locale;
}>;

type ChecklistContentsProps = Readonly<{
  result: PlanChecklistResult;
  locale: Locale;
}>;

function ChecklistContents({ result, locale }: ChecklistContentsProps) {
  const messages = getPlanChecklistMessages(locale);
  const combined = combinePlanChecklist(result.sources);
  const [packedIds, setPackedIds] = useState<ReadonlySet<string>>(() => new Set());

  const incomplete = result.failedTestIds.length > 0 || combined.incompleteTestIds.length > 0;

  const packedCount = combined.items.filter(({ item }) => packedIds.has(item.item_id)).length;

  const number = new Intl.NumberFormat(locale);

  function setPacked(itemId: string, packed: boolean) {
    setPackedIds((previous) => {
      const next = new Set(previous);

      if (packed) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }

      return next;
    });
  }

  return (
    <>
      {incomplete ? (
        <p role="status" className={styles.warning}>
          {messages.incomplete}
        </p>
      ) : null}

      {combined.items.length === 0 ? (
        <p className={styles.description}>{messages.empty}</p>
      ) : (
        <>
          <p role="status" aria-atomic="true" className={styles.progress}>
            {messages.packed} {number.format(packedCount)} / {number.format(combined.items.length)}
          </p>

          <ul className={styles.list}>
            {combined.items.map(({ item, testIds }) => {
              const name = getLocalizedText(item.name_bn, item.name_en, locale);
              const description = getLocalizedText(
                item.description_bn,
                item.description_en,
                locale,
              );

              return (
                <li key={item.item_id} className={styles.item}>
                  <label className={styles.label}>
                    <input
                      type="checkbox"
                      className={styles.checkbox}
                      checked={packedIds.has(item.item_id)}
                      onChange={(event) => setPacked(item.item_id, event.currentTarget.checked)}
                    />
                    <span lang={name?.lang ?? locale}>{name?.text}</span>
                  </label>

                  {description ? (
                    <p lang={description.lang} className={styles.details}>
                      {description.text}
                    </p>
                  ) : null}

                  <p className={styles.details}>{messages.neededFor}</p>

                  <ul>
                    {result.sources
                      .filter((source) => testIds.includes(source.test_id))
                      .map((source) => (
                        <li key={source.test_id} lang={locale}>
                          {locale === 'bn' ? source.name_bn : source.name_en}
                        </li>
                      ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

function ChecklistResource({ hospitalId, testIds, locale }: PlanChecklistProps) {
  const messages = getPlanChecklistMessages(locale);
  const headingId = useId();

  const load = useCallback(
    (signal: AbortSignal) => fetchPlanChecklist(hospitalId, testIds, signal),
    [hospitalId, testIds],
  );

  const { state, reload } = usePublicResource(JSON.stringify([hospitalId, testIds]), load);

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <Card>
        <h2 id={headingId} className={styles.heading}>
          {messages.title}
        </h2>

        <p className={styles.description}>{messages.description}</p>

        {state.status === 'loading' ? <p role="status">{messages.loading}</p> : null}

        {state.status === 'error' ? (
          <p role="status" className={styles.warning}>
            {messages.error}
          </p>
        ) : null}

        {state.status === 'success' ? (
          <ChecklistContents result={state.data} locale={locale} />
        ) : null}

        {state.status !== 'loading' ? (
          <Button variant="secondary" className={styles.retry} onClick={reload}>
            {messages.retry}
          </Button>
        ) : null}

        <p className={styles.details}>{messages.temporary}</p>
      </Card>
    </section>
  );
}

export function PlanChecklist(props: PlanChecklistProps) {
  return <ChecklistResource key={JSON.stringify([props.hospitalId, props.testIds])} {...props} />;
}
