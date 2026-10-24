'use client';

import { useId, useState } from 'react';

import { navigationConfig } from '@/shared/config/navigation';
import { planSharingConfig } from '@/shared/config/plan-sharing';
import { getPlanSharingMessages } from '@/shared/i18n/get-plan-sharing-messages';
import type { Locale } from '@/shared/i18n/types';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

import { useTestPlan } from '../hooks/use-test-plan';
import { encodeSharedPlanFragment } from '../utils/shared-plan-fragment';
import styles from './PlanShareControls.module.css';

type PlanShareControlsProps = Readonly<{
  locale: Locale;
}>;

type SharingContentProps = Readonly<{
  locale: Locale;
  fragment: string | null;
}>;

function SharingContent({ locale, fragment }: SharingContentProps) {
  const messages = getPlanSharingMessages(locale);
  const headingId = useId();
  const linkId = useId();

  const [link, setLink] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');

  function createLink() {
    if (fragment === null) {
      return;
    }

    const url = new URL(navigationConfig.planHref, window.location.origin);
    url.hash = fragment;

    setLink(url.href);
    setCopyState('idle');
  }

  async function copyLink() {
    if (link.length === 0 || copyState === 'copying') {
      return;
    }

    setCopyState('copying');

    try {
      await navigator.clipboard.writeText(link);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  const status =
    copyState === 'copied'
      ? messages.copied
      : copyState === 'failed'
        ? messages.copyFailed
        : copyState === 'copying'
          ? messages.copying
          : '';

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <Card>
        <h2 id={headingId} className={styles.heading}>
          {messages.title}
        </h2>

        <p className={styles.description}>{messages.description}</p>
        <p className={styles.description}>{messages.privacy}</p>

        {fragment === null ? (
          <p>{messages.unavailable}</p>
        ) : (
          <>
            <div className={styles.actions}>
              {link.length === 0 ? (
                <Button variant="secondary" onClick={createLink}>
                  {messages.create}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  disabled={copyState === 'copying'}
                  onClick={() => void copyLink()}
                >
                  {copyState === 'copying' ? messages.copying : messages.copy}
                </Button>
              )}
            </div>

            {link.length > 0 ? (
              <>
                <label htmlFor={linkId} className={styles.label}>
                  {messages.linkLabel}
                </label>

                <textarea
                  id={linkId}
                  className={styles.link}
                  value={link}
                  readOnly
                  dir="ltr"
                  spellCheck={false}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </>
            ) : null}

            <p role="status" aria-atomic="true" className={styles.status}>
              {status}
            </p>
          </>
        )}
      </Card>
    </section>
  );
}

export function PlanShareControls({ locale }: PlanShareControlsProps) {
  const { state } = useTestPlan();

  const fragment = encodeSharedPlanFragment({
    version: planSharingConfig.version,
    hospitalId: state.hospitalId,
    testIds: state.testIds,
  });

  return (
    <SharingContent
      key={JSON.stringify([state.hospitalId, state.testIds])}
      locale={locale}
      fragment={fragment}
    />
  );
}
