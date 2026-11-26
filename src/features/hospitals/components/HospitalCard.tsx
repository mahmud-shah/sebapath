import Link from 'next/link';

import type { Locale, Messages } from '@/shared/i18n/types';
import { getTestDirectoryHref } from '@/shared/lib/navigation/get-test-directory-href';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';

import type { PublicHospital } from '../types/public-hospital';
import { getHelplineHref } from '../utils/get-helpline-href';
import styles from './HospitalCard.module.css';

type HospitalCardProps = Readonly<{
  hospital: PublicHospital;
  locale: Locale;
  messages: Messages['hospitals'];
}>;

export function HospitalCard({ hospital, locale, messages }: HospitalCardProps) {
  const primaryName = locale === 'bn' ? hospital.name_bn : hospital.name_en;
  const secondaryName = locale === 'bn' ? hospital.name_en : hospital.name_bn;
  const secondaryLocale = locale === 'bn' ? 'en' : 'bn';

  return (
    <Link
      href={getTestDirectoryHref(hospital.hospital_id)}
      prefetch={false}
      className={styles.link}
    >
      <Card className={styles.card}>
        {hospital.is_demo ? (
          <div className={styles.badge}>
            <Badge tone="warning">{messages.demoBadge}</Badge>
          </div>
        ) : null}

        <h2 lang={locale} className={styles.name}>
          {primaryName}
        </h2>

        <p lang={secondaryLocale} className={styles.secondaryName}>
          {secondaryName}
        </p>

        {getHelplineHref(hospital) === null ? null : (
          <p className={styles.helpline}>
            {messages.helpline}: <bdi>{hospital.helpline}</bdi>
          </p>
        )}

        <span className={styles.action}>
          {messages.openDirectory}
          <span aria-hidden="true">→</span>
        </span>
      </Card>
    </Link>
  );
}
