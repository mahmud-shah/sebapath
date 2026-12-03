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
import type { ReportRoom } from '../types/report-room';
import { brokerReportSchema } from '../utils/broker-report.schema';
import { placeChoice, readLocationChoice, roomChoice } from '../utils/report-location';
import styles from './BrokerReportForm.module.css';

type BrokerReportFormProps = Readonly<{
  hospitalId: string;
  isDemo: boolean;
  room: Pick<
    NonNullable<PublicTestDetail['room']>,
    'room_id' | 'name_bn' | 'name_en' | 'room_number'
  > | null;
  rooms: readonly ReportRoom[] | null;
}>;

export function BrokerReportForm({ hospitalId, isDemo, room, rooms }: BrokerReportFormProps) {
  const { locale } = usePreferences();
  const messages = getReportMessages(locale);
  const categoryId = useId();
  const locationId = useId();
  const locationHintId = `${locationId}-hint`;

  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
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

    const input = brokerReportSchema.safeParse({ category, ...readLocationChoice(location) });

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

  const roomName = (choice: Pick<ReportRoom, 'name_bn' | 'name_en' | 'room_number'>) =>
    `${locale === 'bn' ? choice.name_bn : choice.name_en} (${choice.room_number})`;
  const collator = new Intl.Collator(locale);
  const otherRooms = (rooms ?? [])
    .filter((choice) => choice.room_id !== room?.room_id)
    .map((choice) => ({ id: choice.room_id, label: roomName(choice) }))
    .sort((first, second) => collator.compare(first.label, second.label));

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
                  id={locationId}
                  label={messages.locationLabel}
                  value={location}
                  aria-describedby={locationHintId}
                  onChange={(event) => setLocation(event.target.value)}
                >
                  <option value="">{messages.locationUnspecified}</option>

                  {room ? (
                    <optgroup label={messages.testRoomGroup}>
                      <option value={roomChoice(room.room_id)}>{roomName(room)}</option>
                    </optgroup>
                  ) : null}

                  <optgroup label={messages.placesGroup}>
                    {reportsConfig.places.map((place) => (
                      <option key={place} value={placeChoice(place)}>
                        {messages.places[place]}
                      </option>
                    ))}
                  </optgroup>

                  {otherRooms.length > 0 ? (
                    <optgroup label={messages.otherRoomsGroup}>
                      {otherRooms.map((choice) => (
                        <option key={choice.id} value={roomChoice(choice.id)}>
                          {choice.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </Select>

                <p id={locationHintId} className={styles.hint}>
                  {messages.locationHint}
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
