'use client';

import { useEffect, useRef } from 'react';

import { publicApiConfig } from '@/shared/config/public-api';
import { usePublicResource } from '@/shared/hooks/use-public-resource';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { fetchPublicHospitals } from '../services/fetch-public-hospitals';
import { HospitalCard } from './HospitalCard';
import styles from './HospitalSelectionPage.module.css';

export function HospitalSelectionPage() {
  const { locale, messages } = usePreferences();
  const { state, reload } = usePublicResource(publicApiConfig.hospitalsPath, fetchPublicHospitals);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusAfterRetry = useRef(false);

  useEffect(() => {
    if (focusAfterRetry.current && state.status !== 'loading') {
      headingRef.current?.focus();
      focusAfterRetry.current = false;
    }
  }, [state.status]);

  const retry = () => {
    focusAfterRetry.current = true;
    reload();
  };

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <div className={styles.introduction}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
          {messages.hospitals.heading}
        </h1>

        <p className={styles.description}>{messages.hospitals.description}</p>
      </div>

      {state.status === 'loading' ? (
        <StatusMessage
          title={messages.hospitals.loadingTitle}
          description={messages.hospitals.loadingDescription}
          live="polite"
        />
      ) : null}

      {state.status === 'error' ? (
        <StatusMessage
          title={messages.hospitals.errorTitle}
          description={messages.hospitals.errorDescription}
          tone="error"
          live="polite"
          action={<Button onClick={retry}>{messages.hospitals.retry}</Button>}
        />
      ) : null}

      {state.status === 'success' && state.data.length === 0 ? (
        <StatusMessage
          title={messages.hospitals.emptyTitle}
          description={messages.hospitals.emptyDescription}
          action={<Button onClick={retry}>{messages.hospitals.retry}</Button>}
        />
      ) : null}

      {state.status === 'success' && state.data.length > 0 ? (
        <div className={styles.results}>
          {state.data.some((hospital) => hospital.is_demo) ? (
            <StatusMessage
              title={messages.hospitals.demoTitle}
              description={messages.hospitals.demoDescription}
              tone="warning"
            />
          ) : null}

          <ul className={styles.list}>
            {state.data.map((hospital) => (
              <li key={hospital.hospital_id}>
                <HospitalCard hospital={hospital} locale={locale} messages={messages.hospitals} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </PageShell>
  );
}
