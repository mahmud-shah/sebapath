'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type { PublicTestDetail } from '@/features/tests/types/public-test-detail';
import { reportsConfig } from '@/shared/config/reports';
import { useOnlineStatus } from '@/shared/hooks/use-online-status';
import { getReportMessages } from '@/shared/i18n/get-report-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Select } from '@/shared/ui/Select';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import { useBrokerReport } from '../hooks/use-broker-report';
import { brokerReportSchema } from '../utils/broker-report.schema';
import styles from './BrokerReportForm.module.css';

type BrokerReportFormProps = Readonly<{
  hospitalId: string;
  isDemo: boolean;
  room: Pick<
    NonNullable<PublicTestDetail['room']>,
    'room_id' | 'name_bn' | 'name_en' | 'room_number'
  > | null;
}>;

export function BrokerReportForm({ hospitalId, isDemo, room }: BrokerReportFormProps) {
  const { locale } = usePreferences();
  const messages = getReportMessages(locale);
  const categoryId = useId();
  const roomId = useId();
  const roomHintId = `${roomId}-hint`;

  const [category, setCategory] = useState('');
  const [selectedRoom, setSelectedRoom] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [offlineAttempt, setOfflineAttempt] = useState(false);
  const online = useOnlineStatus();
  const successRef = useRef<HTMLDivElement>(null);

  const { state, submit } = useBrokerReport(hospitalId);
  const busy = state.status === 'submitting';

  useEffect(() => {
    if (state.status === 'success') {
      successRef.current?.focus();
    }
  }, [state.status]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy || state.status === 'success') {
      return;
    }

    const input = brokerReportSchema.safeParse(
      selectedRoom ? { category, room_id: selectedRoom } : { category },
    );

    if (!input.success) {
      setInvalid(true);
      document.getElementById(categoryId)?.focus();
      return;
    }

    setInvalid(false);

    if (!online) {
      setOfflineAttempt(true);
      return;
    }

    setOfflineAttempt(false);
    void submit(input.data);
  }

  const errors = {
    'rate-limited': {
      title: messages.rateTitle,
      description: messages.rateDescription,
    },
    rejected: {
      title: messages.rejectedTitle,
      description: messages.rejectedDescription,
    },
    unavailable: {
      title: messages.unavailableTitle,
      description: messages.unavailableDescription,
    },
    uncertain: {
      title: messages.uncertainTitle,
      description: messages.uncertainDescription,
    },
  };

  return (
    <section>
      <Card>
        <h2>{messages.heading}</h2>

        <p className={styles.description}>{messages.description}</p>
        <p className={styles.description}>{messages.privacy}</p>

        {isDemo ? <p className={styles.demoNotice}>{messages.demoNotice}</p> : null}

        {state.status === 'success' ? (
          <div ref={successRef} tabIndex={-1}>
            <StatusMessage
              title={messages.successTitle}
              description={messages.successDescription}
              tone="success"
              live="polite"
              headingLevel={3}
            />

            <p className={styles.reference}>
              {messages.reference} <bdi>{state.reportId}</bdi>
            </p>
          </div>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <fieldset disabled={busy} aria-label={messages.heading} className={styles.fields}>
              <Select
                id={categoryId}
                label={messages.categoryLabel}
                value={category}
                aria-invalid={invalid}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setInvalid(false);
                }}
              >
                <option value="">{messages.chooseCategory}</option>

                {reportsConfig.categories.map((value) => (
                  <option key={value} value={value}>
                    {messages.categories[value]}
                  </option>
                ))}
              </Select>

              <div>
                <Select
                  id={roomId}
                  label={messages.roomLabel}
                  value={selectedRoom}
                  aria-describedby={roomHintId}
                  onChange={(event) => setSelectedRoom(event.target.value)}
                >
                  <option value="">{messages.roomUnspecified}</option>

                  {room ? (
                    <option value={room.room_id}>
                      {locale === 'bn' ? room.name_bn : room.name_en}
                      {' ('}
                      {room.room_number}
                      {')'}
                    </option>
                  ) : null}
                </Select>

                <p id={roomHintId} className={styles.hint}>
                  {messages.roomHint}
                </p>
              </div>

              <Button type="submit" disabled={busy} className={styles.submit}>
                {busy ? messages.submitting : messages.submit}
              </Button>
            </fieldset>

            {invalid ? (
              <StatusMessage
                title={messages.validationTitle}
                description={messages.validationDescription}
                tone="error"
                live="polite"
                headingLevel={3}
              />
            ) : null}

            {offlineAttempt && !online ? (
              <StatusMessage
                title={messages.offlineTitle}
                description={messages.offlineDescription}
                tone="warning"
                live="polite"
                headingLevel={3}
              />
            ) : null}

            {state.status === 'submitting' ? (
              <StatusMessage
                title={messages.sendingTitle}
                description={messages.sendingDescription}
                live="polite"
                headingLevel={3}
              />
            ) : null}

            {state.status === 'error' ? (
              <StatusMessage
                title={errors[state.kind].title}
                description={errors[state.kind].description}
                tone={state.kind === 'uncertain' ? 'warning' : 'error'}
                live="polite"
                headingLevel={3}
              />
            ) : null}
          </form>
        )}
      </Card>
    </section>
  );
}
