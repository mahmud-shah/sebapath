'use client';

import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { getTestTrustMessages } from '@/shared/i18n/get-test-trust-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import detailStyles from './TestDetail.module.css';
import styles from './TestInstructions.module.css';

type TestPaymentDetailsProps = Readonly<{
  room: PublicTestDetail['payment_room'] | null;
}>;

export function TestPaymentDetails({ room }: TestPaymentDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestTrustMessages(locale);
  const detailMessages = getTestDetailMessages(locale);

  const fields = [
    {
      label: messages.paymentCounter,
      value: getLocalizedText(room?.name_bn ?? null, room?.name_en ?? null, locale),
    },
    {
      label: detailMessages.building,
      value: getLocalizedText(
        room?.building_name_bn ?? null,
        room?.building_name_en ?? null,
        locale,
      ),
    },
    {
      label: detailMessages.floor,
      value: getLocalizedText(room?.floor_label_bn ?? null, room?.floor_label_en ?? null, locale),
    },
    {
      label: detailMessages.room,
      value: room?.room_number ? { text: room.room_number, lang: locale } : null,
    },
  ];

  const directions = getLocalizedText(
    room?.directions_bn ?? null,
    room?.directions_en ?? null,
    locale,
  );

  return (
    <section>
      <Card>
        <h2 className={detailStyles.sectionHeading}>{messages.paymentHeading}</h2>

        {room === null ? (
          <p className={styles.description}>{messages.paymentUnknown}</p>
        ) : (
          <>
            <dl className={detailStyles.facts}>
              {fields.map((field) => (
                <div key={field.label} className={detailStyles.fact}>
                  <dt>{field.label}</dt>
                  <dd lang={field.value?.lang ?? locale}>
                    {field.value?.text ?? detailMessages.unknown}
                  </dd>
                </div>
              ))}
            </dl>

            {directions ? (
              <div className={detailStyles.directions}>
                <h3 className={detailStyles.directionsHeading}>
                  {detailMessages.directionsHeading}
                </h3>

                <p lang={directions.lang} className={detailStyles.directionsText}>
                  {directions.text}
                </p>
              </div>
            ) : null}
          </>
        )}

        <p className={styles.notice}>{messages.paymentReminder}</p>
      </Card>
    </section>
  );
}
