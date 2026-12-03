'use client';

import Link from 'next/link';

import { HospitalNotices } from '@/features/notices/components/HospitalNotices';
import type { PublicNotice } from '@/features/notices/types/public-notice';
import { BrokerReportForm } from '@/features/reports/components/BrokerReportForm';
import type { ReportRoom } from '@/features/reports/types/report-room';
import { TestPlanSelection } from '@/features/test-plan/components/TestPlanSelection';
import { appConfig } from '@/shared/config/app';
import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { getTestDirectoryHref } from '@/shared/lib/navigation/get-test-directory-href';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import type { PublicTestDetail } from '../types/public-test-detail';
import styles from './TestDetail.module.css';
import { TestHelplineDetails } from './TestHelplineDetails';
import { TestItemsDetails } from './TestItemsDetails';
import { TestLocationDetails } from './TestLocationDetails';
import { TestPaymentDetails } from './TestPaymentDetails';
import { TestPreparationDetails } from './TestPreparationDetails';
import { TestPriceDetails } from './TestPriceDetails';
import { TestTimingDetails } from './TestTimingDetails';

type HospitalTestDetailPageProps = Readonly<{
  test: PublicTestDetail;
  notices: readonly PublicNotice[] | null;
  rooms: readonly ReportRoom[] | null;
}>;

export function HospitalTestDetailPage({ test, notices, rooms }: HospitalTestDetailPageProps) {
  const { locale, messages } = usePreferences();
  const detailMessages = getTestDetailMessages(locale);
  const hospital = test.hospital;

  if (hospital === null) {
    return null;
  }

  const primaryName = locale === 'bn' ? test.name_bn : test.name_en;
  const secondaryName = locale === 'bn' ? test.name_en : test.name_bn;
  const secondaryLocale = locale === 'bn' ? 'en' : 'bn';
  const hospitalName = locale === 'bn' ? hospital.name_bn : hospital.name_en;

  const explanation = getLocalizedText(test.explanation_bn, test.explanation_en, locale);

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <Link
        href={getTestDirectoryHref(test.hospital_id)}
        prefetch={false}
        className={styles.backLink}
      >
        {detailMessages.backToDirectory}
      </Link>

      <div className={styles.introduction}>
        <p lang={locale} className={styles.hospitalName}>
          {hospitalName}
        </p>

        <h1 lang={locale} className={styles.heading}>
          {primaryName}
        </h1>

        <p lang={secondaryLocale} className={styles.secondaryName}>
          {secondaryName}
        </p>

        {explanation ? (
          <p lang={explanation.lang} className={styles.explanation}>
            {explanation.text}
          </p>
        ) : null}
      </div>

      <div className={styles.stack}>
        {hospital.is_demo ? (
          <StatusMessage
            title={messages.hospitals.demoTitle}
            description={messages.hospitals.demoDescription}
            tone="warning"
          />
        ) : null}

        <HospitalNotices notices={notices} />

        <TestPlanSelection
          key={`plan:${test.hospital_id}:${test.test_id}`}
          hospitalId={test.hospital_id}
          testId={test.test_id}
          locale={locale}
        />

        <TestPreparationDetails
          fastingRequired={test.fasting_required}
          preparations={test.preparations}
        />

        <TestLocationDetails test={test} />

        <TestTimingDetails test={test} />

        <TestItemsDetails links={test.checklist_links} />

        <TestPriceDetails test={test} isDemo={hospital.is_demo} />

        <TestPaymentDetails room={test.payment_room} />

        <TestHelplineDetails hospital={hospital} />

        <BrokerReportForm
          key={`report:${test.hospital_id}:${test.test_id}`}
          hospitalId={test.hospital_id}
          isDemo={hospital.is_demo}
          room={test.room}
          rooms={rooms}
        />

        <p className={styles.updatedAt}>
          {detailMessages.updatedAt}{' '}
          <time dateTime={test.updated_at}>
            {new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: appConfig.timezone,
            }).format(new Date(test.updated_at))}
          </time>
        </p>
      </div>
    </PageShell>
  );
}
