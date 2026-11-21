'use client';

import { useCallback } from 'react';

import type { PublicNotice } from '@/features/notices/types/public-notice';
import { selectTestLinkedNotices } from '@/features/notices/utils/select-notices';
import { TestSummaryCard } from '@/features/tests/components/TestSummaryCard';
import { usePublicResource } from '@/shared/hooks/use-public-resource';
import { getSearchMessages } from '@/shared/i18n/get-search-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { fetchHospitalSearch } from '../services/fetch-hospital-search';
import styles from './HospitalSearchResults.module.css';

type HospitalSearchResultsProps = Readonly<{
  hospitalId: string;
  query: string;
  notices: readonly PublicNotice[];
}>;

export function HospitalSearchResults({ hospitalId, query, notices }: HospitalSearchResultsProps) {
  const { locale } = usePreferences();
  const messages = getSearchMessages(locale);

  const load = useCallback(
    (signal: AbortSignal) => fetchHospitalSearch(hospitalId, query, signal),
    [hospitalId, query],
  );

  const { state, reload } = usePublicResource(`${hospitalId}:${query}`, load);

  if (state.status === 'loading') {
    return (
      <StatusMessage
        title={messages.loadingTitle}
        description={messages.loadingDescription}
        live="polite"
      />
    );
  }

  if (state.status === 'error') {
    return (
      <StatusMessage
        title={messages.errorTitle}
        description={messages.errorDescription}
        tone="error"
        live="polite"
        action={
          <Button type="button" onClick={reload}>
            {messages.retry}
          </Button>
        }
      />
    );
  }

  const count = new Intl.NumberFormat(locale).format(state.data.data.length);

  return (
    <section className={styles.results}>
      <div role="status" aria-live="polite" aria-atomic="true">
        <h2 className={styles.heading}>
          {messages.resultsFor} «{query}»
        </h2>

        <p className={styles.count}>
          {messages.countLabel} {count}
        </p>
      </div>

      {state.data.data.length === 0 ? (
        <StatusMessage
          title={messages.emptyTitle}
          description={messages.emptyDescription}
          headingLevel={3}
        />
      ) : (
        <ul className={styles.list}>
          {state.data.data.map((test) => (
            <li key={test.test_id}>
              <TestSummaryCard
                test={test}
                locale={locale}
                notices={selectTestLinkedNotices(notices, test.test_id)}
              />
            </li>
          ))}
        </ul>
      )}

      {state.data.meta.has_more ? (
        <StatusMessage
          title={messages.moreTitle}
          description={messages.moreDescription}
          headingLevel={3}
        />
      ) : null}
    </section>
  );
}
