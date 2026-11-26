import { appConfig } from '@/shared/config/app';
import { getTestTrustMessages } from '@/shared/i18n/get-test-trust-messages';
import type { Locale } from '@/shared/i18n/types';
import { Card } from '@/shared/ui/Card';

import type { PublicHospital } from '../types/public-hospital';
import { getHelplineHref } from '../utils/get-helpline-href';
import styles from './HospitalHelpline.module.css';

type HospitalHelplineProps = Readonly<{
  hospital: Pick<PublicHospital, 'helpline' | 'helpline_verified_at' | 'is_demo'>;
  locale: Locale;
}>;

export function HospitalHelpline({ hospital, locale }: HospitalHelplineProps) {
  const href = getHelplineHref(hospital);

  if (href === null || hospital.helpline_verified_at === null) {
    return null;
  }

  const messages = getTestTrustMessages(locale);

  return (
    <Card>
      <h2 className={styles.heading}>{messages.helplineHeading}</h2>

      <a href={href} className={styles.call}>
        {messages.call}: <bdi>{hospital.helpline}</bdi>
      </a>

      <p className={styles.verified}>
        {messages.verifiedAt}{' '}
        <time dateTime={hospital.helpline_verified_at}>
          {new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium',
            timeZone: appConfig.timezone,
          }).format(new Date(hospital.helpline_verified_at))}
        </time>
      </p>
    </Card>
  );
}
