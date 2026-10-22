'use client';

import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { getTestInstructionsMessages } from '@/shared/i18n/get-test-instructions-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import styles from './TestDetail.module.css';

type TestTimingDetailsProps = Readonly<{
  test: Pick<
    PublicTestDetail,
    | 'operating_hours_bn'
    | 'operating_hours_en'
    | 'sample_collection_hours_bn'
    | 'sample_collection_hours_en'
    | 'report_delivery_bn'
    | 'report_delivery_en'
    | 'token_required'
    | 'appointment_required'
  >;
}>;

export function TestTimingDetails({ test }: TestTimingDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestInstructionsMessages(locale);
  const detailMessages = getTestDetailMessages(locale);

  const timings = [
    {
      label: messages.operatingHours,
      value: getLocalizedText(test.operating_hours_bn, test.operating_hours_en, locale),
    },
    {
      label: messages.sampleCollectionHours,
      value: getLocalizedText(
        test.sample_collection_hours_bn,
        test.sample_collection_hours_en,
        locale,
      ),
    },
    {
      label: messages.reportDelivery,
      value: getLocalizedText(test.report_delivery_bn, test.report_delivery_en, locale),
    },
  ];

  const requirements = [
    {
      label: messages.tokenRequired,
      value: test.token_required,
    },
    {
      label: messages.appointmentRequired,
      value: test.appointment_required,
    },
  ];

  return (
    <section>
      <Card>
        <h2 className={styles.sectionHeading}>{messages.timingHeading}</h2>

        <dl className={styles.facts}>
          {timings.map((timing) => (
            <div key={timing.label} className={styles.fact}>
              <dt>{timing.label}</dt>
              <dd lang={timing.value?.lang ?? locale}>
                {timing.value?.text ?? detailMessages.unknown}
              </dd>
            </div>
          ))}

          {requirements.map((requirement) => (
            <div key={requirement.label} className={styles.fact}>
              <dt>{requirement.label}</dt>
              <dd>
                {requirement.value === null
                  ? detailMessages.unknown
                  : requirement.value
                    ? messages.yes
                    : messages.no}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </section>
  );
}
