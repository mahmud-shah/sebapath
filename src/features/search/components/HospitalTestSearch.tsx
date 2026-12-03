'use client';

import { useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import type { PublicNotice } from '@/features/notices/types/public-notice';
import { searchConfig } from '@/shared/config/search';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import { getSearchMessages } from '@/shared/i18n/get-search-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { searchQuerySchema } from '../utils/search-query.schema';
import { HospitalSearchResults } from './HospitalSearchResults';
import styles from './HospitalTestSearch.module.css';

type HospitalTestSearchProps = Readonly<{
  hospitalId: string;
  notices: readonly PublicNotice[];
  children: ReactNode;
}>;

export function HospitalTestSearch({ hospitalId, notices, children }: HospitalTestSearchProps) {
  const { locale } = usePreferences();
  const messages = getSearchMessages(locale);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);

  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [offlineAttempt, setOfflineAttempt] = useState(false);
  const online = useOnlineStatus();
  const [submitted, setSubmitted] = useState<{
    query: string;
    attempt: number;
  } | null>(null);

  function clearSearch() {
    setDraft('');
    setInvalid(false);
    setOfflineAttempt(false);
    setSubmitted(null);
    inputRef.current?.focus();
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (composing.current) {
      return;
    }

    if (draft.trim().length === 0) {
      clearSearch();
      return;
    }

    const result = searchQuerySchema.safeParse({ q: draft });

    if (!result.success) {
      setInvalid(true);
      setSubmitted(null);
      inputRef.current?.focus();
      return;
    }

    setInvalid(false);

    if (!online) {
      setOfflineAttempt(true);
      setSubmitted(null);
      return;
    }

    setOfflineAttempt(false);
    setSubmitted((previous) => ({
      query: result.data.q,
      attempt: (previous?.attempt ?? 0) + 1,
    }));
  }

  return (
    <div className={styles.root}>
      <form
        role="search"
        aria-label={messages.region}
        className={styles.form}
        onSubmit={submitSearch}
      >
        <Input
          ref={inputRef}
          id={inputId}
          type="search"
          label={messages.label}
          hint={messages.hint}
          placeholder={messages.placeholder}
          {...(invalid ? { error: messages.invalid } : {})}

          value={draft}
          maxLength={searchConfig.maxQueryLength}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.nativeEvent.isComposing || composing.current)) {
              event.preventDefault();
            }
          }}
        />

        <div className={styles.actions}>
          <Button type="submit">{messages.submit}</Button>

          {draft.length > 0 || submitted !== null ? (
            <Button type="button" variant="secondary" onClick={clearSearch}>
              {messages.clear}
            </Button>
          ) : null}
        </div>
      </form>

      {offlineAttempt && !online ? (
        <StatusMessage
          title={messages.offlineTitle}
          description={messages.offlineDescription}
          tone="warning"
          live="polite"
          headingLevel={2}
        />
      ) : null}

      {submitted === null ? (
        children
      ) : (
        <HospitalSearchResults
          key={`${hospitalId}:${submitted.query}:${submitted.attempt}`}
          hospitalId={hospitalId}
          notices={notices}
          query={submitted.query}
        />
      )}
    </div>
  );
}
