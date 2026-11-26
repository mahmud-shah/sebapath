'use client';

import Link from 'next/link';

import { HospitalNotices } from '@/features/notices/components/HospitalNotices';
import type { PublicNotice } from '@/features/notices/types/public-notice';
import {
  selectHospitalNotices,
  selectTestLinkedNotices,
} from '@/features/notices/utils/select-notices';
import { HospitalTestSearch } from '@/features/search/components/HospitalTestSearch';
import { TestSummaryCard } from '@/features/tests/components/TestSummaryCard';
import type { TestDirectoryPage } from '@/features/tests/types/test-directory-page';
import { navigationConfig } from '@/shared/config/navigation';
import { testDirectoryConfig } from '@/shared/config/test-directory';
import { getTestDirectoryHref } from '@/shared/lib/navigation/get-test-directory-href';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import type { PublicHospital } from '../types/public-hospital';
import { HospitalHelpline } from './HospitalHelpline';
import styles from './HospitalTestDirectoryPage.module.css';
import { TestPlanSelection } from '@/features/test-plan/components/TestPlanSelection';

type HospitalTestDirectoryPageProps = Readonly<{
  hospital: PublicHospital;
  directory: TestDirectoryPage;
  notices: readonly PublicNotice[] | null;
}>;

export function HospitalTestDirectoryPage({
  hospital,
  directory,
  notices,
}: HospitalTestDirectoryPageProps) {
  const { locale, messages } = usePreferences();
  const { page, page_size: pageSize, has_more: hasMore } = directory.pagination;
  const hospitalName = locale === 'bn' ? hospital.name_bn : hospital.name_en;
  const canGoNext = hasMore && page < testDirectoryConfig.maxPage;

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      footer={<p>{messages.setup.privacy}</p>}
    >
      <Link href={navigationConfig.homeHref} prefetch={false} className={styles.backLink}>
        {messages.directory.changeHospital}
      </Link>

      <div className={styles.introduction}>
        <p lang={locale} className={styles.hospitalName}>
          {hospitalName}
        </p>

        <h1 className={styles.heading}>{messages.directory.heading}</h1>

        <p className={styles.description}>{messages.directory.description}</p>
      </div>

      <div className={styles.content}>
        {hospital.is_demo ? (
          <StatusMessage
            title={messages.hospitals.demoTitle}
            description={messages.hospitals.demoDescription}
            tone="warning"
          />
        ) : null}

        <HospitalHelpline hospital={hospital} locale={locale} />

        <HospitalNotices notices={notices === null ? null : selectHospitalNotices(notices)} />

        <TestPlanSelection
          key={`plan:${hospital.hospital_id}`}
          hospitalId={hospital.hospital_id}
          locale={locale}
        />

        <HospitalTestSearch
          key={`search:${hospital.hospital_id}`}
          hospitalId={hospital.hospital_id}
          notices={notices ?? []}
        >
          {directory.data.length > 0 ? (
            <ul className={styles.list}>
              {directory.data.map((test) => (
                <li key={test.test_id}>
                  <TestSummaryCard
                    test={test}
                    locale={locale}
                    notices={selectTestLinkedNotices(notices ?? [], test.test_id)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <StatusMessage
              title={messages.directory.emptyTitle}
              description={messages.directory.emptyDescription}
            />
          )}

          <nav aria-label={messages.directory.pagination} className={styles.pagination}>
            {page > 1 ? (
              <Link
                href={getTestDirectoryHref(hospital.hospital_id, page - 1, pageSize)}
                prefetch={false}
                scroll={false}
                className={styles.pageLink}
              >
                {messages.directory.previous}
              </Link>
            ) : (
              <span aria-disabled="true" className={styles.disabled}>
                {messages.directory.previous}
              </span>
            )}

            <span className={styles.pageNumber}>
              {messages.directory.page} {new Intl.NumberFormat(locale).format(page)}
            </span>

            {canGoNext ? (
              <Link
                href={getTestDirectoryHref(hospital.hospital_id, page + 1, pageSize)}
                prefetch={false}
                scroll={false}
                className={styles.pageLink}
              >
                {messages.directory.next}
              </Link>
            ) : (
              <span aria-disabled="true" className={styles.disabled}>
                {messages.directory.next}
              </span>
            )}
          </nav>
        </HospitalTestSearch>
      </div>
    </PageShell>
  );
}
