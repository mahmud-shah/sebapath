'use client';

import Link from 'next/link';
import { useCallback, useId } from 'react';

import { usePublicResource } from '@/shared/hooks/use-public-resource';
import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getPlanLocationMessages } from '@/shared/i18n/get-plan-location-messages';
import type { Locale } from '@/shared/i18n/types';
import { getTestDetailHref } from '@/shared/lib/navigation/get-test-detail-href';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

import { fetchPlanLocations, type PlanLocationsResult } from '../services/fetch-plan-locations';
import { groupPlanLocations } from '../utils/group-plan-locations';
import type { PlanLocationRecord } from '../utils/plan-location.schema';
import styles from './PlanLocations.module.css';

type PlanLocationsProps = Readonly<{
  hospitalId: string;
  testIds: readonly string[];
  locale: Locale;
}>;

type TestLinksProps = Readonly<{
  tests: readonly PlanLocationRecord[];
  locale: Locale;
}>;

function TestLinks({ tests, locale }: TestLinksProps) {
  return (
    <ul className={styles.tests}>
      {tests.map((test) => (
        <li key={test.test_id}>
          <Link
            href={getTestDetailHref(test.hospital_id, test.test_id)}
            prefetch={false}
            className={styles.link}
            lang={locale}
          >
            {locale === 'bn' ? test.name_bn : test.name_en}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function LocationContents({
  hospitalId,
  result,
  locale,
}: Readonly<{
  hospitalId: string;
  result: PlanLocationsResult;
  locale: Locale;
}>) {
  const messages = getPlanLocationMessages(locale);

  // A room ID alone is insufficient when its related details are missing.
  const sources = result.sources.map((test) =>
    test.room === null ? { ...test, room_id: null } : test,
  );

  const { groups, unlocatedTests } = groupPlanLocations(hospitalId, sources);

  return (
    <>
      {result.sources.some((test) => test.hospital.is_demo) ? (
        <p className={styles.notice}>{messages.demo}</p>
      ) : null}

      {result.failedTestIds.length > 0 ? (
        <p role="status" className={styles.notice}>
          {messages.partial}
        </p>
      ) : null}

      <ul className={styles.groups}>
        {groups.map((group) => {
          const room = group.tests[0]?.room;

          if (!room) {
            return null;
          }

          const conflicting = group.tests.some(
            (test) => JSON.stringify(test.room) !== JSON.stringify(room),
          );

          const name = getLocalizedText(room.name_bn, room.name_en, locale);
          const building = getLocalizedText(room.building_name_bn, room.building_name_en, locale);
          const floor = getLocalizedText(room.floor_label_bn, room.floor_label_en, locale);
          const directions = getLocalizedText(room.directions_bn, room.directions_en, locale);

          const facts = [
            {
              label: messages.building,
              text: building?.text ?? messages.unknown,
              lang: building?.lang ?? locale,
            },
            {
              label: messages.floor,
              text:
                floor?.text ??
                (room.floor_number === null
                  ? messages.unknown
                  : new Intl.NumberFormat(locale).format(room.floor_number)),
              lang: floor?.lang ?? locale,
            },
            {
              label: messages.roomNumber,
              text: room.room_number?.trim() || messages.unknown,
              lang: locale,
            },
            {
              label: messages.directions,
              text: directions?.text ?? messages.unknown,
              lang: directions?.lang ?? locale,
            },
          ];

          return (
            <li key={group.roomId} className={styles.group}>
              <h3
                className={styles.groupHeading}
                lang={conflicting ? locale : (name?.lang ?? locale)}
              >
                {conflicting ? messages.room : (name?.text ?? messages.room)}
              </h3>

              {conflicting ? (
                <p className={styles.notice}>{messages.conflict}</p>
              ) : (
                <dl className={styles.facts}>
                  {facts.map((fact) => (
                    <div key={fact.label} className={styles.fact}>
                      <dt>{fact.label}</dt>
                      <dd lang={fact.lang}>{fact.text}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <TestLinks tests={group.tests} locale={locale} />
            </li>
          );
        })}

        {unlocatedTests.length > 0 ? (
          <li className={styles.group}>
            <h3 className={styles.groupHeading}>{messages.missing}</h3>
            <p className={styles.description}>{messages.missingDescription}</p>
            <TestLinks tests={unlocatedTests} locale={locale} />
          </li>
        ) : null}
      </ul>
    </>
  );
}

export function PlanLocations({ hospitalId, testIds, locale }: PlanLocationsProps) {
  const messages = getPlanLocationMessages(locale);
  const headingId = useId();

  const load = useCallback(
    (signal: AbortSignal) => fetchPlanLocations(hospitalId, testIds, signal),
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
        <p className={styles.description}>{messages.limitation}</p>

        {state.status === 'loading' ? <p role="status">{messages.loading}</p> : null}

        {state.status === 'error' ? (
          <p role="status" className={styles.notice}>
            {messages.error}
          </p>
        ) : null}

        {state.status === 'success' ? (
          <LocationContents hospitalId={hospitalId} result={state.data} locale={locale} />
        ) : null}

        {state.status !== 'loading' ? (
          <Button variant="secondary" onClick={reload}>
            {messages.retry}
          </Button>
        ) : null}
      </Card>
    </section>
  );
}
