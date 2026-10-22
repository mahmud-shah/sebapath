'use client';

import { appConfig } from '@/shared/config/app';
import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import { getGoogleMapsHref } from '../utils/get-google-maps-href';
import styles from './TestDetail.module.css';

/**
 * Props for type TestLocationDetailsProps = Readonly<{
  test: PublicTestDetail;
}>;**/

type TestLocationDetailsProps = Readonly<{
  test: Pick<PublicTestDetail, 'hospital' | 'department' | 'room'>;
}>;

export function TestLocationDetails({ test }: TestLocationDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestDetailMessages(locale);
  const hospital = test.hospital;
  const room = test.room;

  if (hospital === null) {
    return null;
  }

  const roomMapHref = getGoogleMapsHref(room, hospital.is_demo);
  const mapDestination = roomMapHref ? room : hospital;
  const mapHref = roomMapHref ?? getGoogleMapsHref(hospital, hospital.is_demo);

  const mapLabel =
    mapDestination?.map_target_type === 'entrance'
      ? messages.entranceMap
      : mapDestination?.map_target_type === 'building'
        ? messages.buildingMap
        : messages.hospitalMap;

  const directions = getLocalizedText(
    room?.directions_bn ?? null,
    room?.directions_en ?? null,
    locale,
  );

  const fields = [
    {
      label: messages.department,
      value: getLocalizedText(
        test.department?.name_bn ?? null,
        test.department?.name_en ?? null,
        locale,
      ),
    },
    {
      label: messages.building,
      value: getLocalizedText(
        room?.building_name_bn ?? null,
        room?.building_name_en ?? null,
        locale,
      ),
    },
    {
      label: messages.floor,
      value: getLocalizedText(room?.floor_label_bn ?? null, room?.floor_label_en ?? null, locale),
    },
    {
      label: messages.room,
      value: room?.room_number ? { text: room.room_number, lang: locale } : null,
    },
    {
      label: messages.landmark,
      value: getLocalizedText(room?.landmark_bn ?? null, room?.landmark_en ?? null, locale),
    },
  ];

  return (
    <section>
      <Card>
        <h2 className={styles.sectionHeading}>{messages.locationHeading}</h2>

        <dl className={styles.facts}>
          {fields.map((field) => (
            <div key={field.label} className={styles.fact}>
              <dt>{field.label}</dt>
              <dd lang={field.value?.lang ?? locale}>{field.value?.text ?? messages.unknown}</dd>
            </div>
          ))}
        </dl>

        <div className={styles.directions}>
          <h3 className={styles.directionsHeading}>{messages.directionsHeading}</h3>

          <div className={styles.stack}>
            {mapHref ? (
              <div className={styles.stack}>
                <a
                  href={mapHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className={styles.mapLink}
                >
                  {mapLabel}
                </a>

                <p className={styles.mapNote}>{messages.mapExplanation}</p>

                {mapDestination?.map_verified_at ? (
                  <p className={styles.mapNote}>
                    {messages.mapVerifiedAt}{' '}
                    <time dateTime={mapDestination.map_verified_at}>
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: 'medium',
                        timeZone: appConfig.timezone,
                      }).format(new Date(mapDestination.map_verified_at))}
                    </time>
                  </p>
                ) : null}
              </div>
            ) : null}

            <p lang={directions?.lang ?? locale} className={styles.directionsText}>
              {directions?.text ?? messages.directionsUnknown}
            </p>
          </div>
        </div>
      </Card>
    </section>
  );
}
