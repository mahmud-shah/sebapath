'use client';

import { getHelplineHref } from '@/features/hospitals/utils/get-helpline-href';
import { appConfig } from '@/shared/config/app';
import { getTestTrustMessages } from '@/shared/i18n/get-test-trust-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import detailStyles from './TestDetail.module.css';
import styles from './TestInstructions.module.css';

type TestHelplineDetailsProps = Readonly<{
  hospital: PublicTestDetail['hospital'];
}>;

export function TestHelplineDetails({ hospital }: TestHelplineDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestTrustMessages(locale);
  const href = getHelplineHref(hospital);

  return (
    <section>
      <Card>
        <h2 className={detailStyles.sectionHeading}>{messages.helplineHeading}</h2>

        {href && hospital ? (
          <div className={detailStyles.stack}>
            <a href={href} className={detailStyles.mapLink}>
              {messages.call}: <bdi>{hospital.helpline}</bdi>
            </a>

            {hospital.helpline_verified_at ? (
              <p className={styles.description}>
                {messages.verifiedAt}{' '}
                <time dateTime={hospital.helpline_verified_at}>
                  {new Intl.DateTimeFormat(locale, {
                    dateStyle: 'medium',
                    timeZone: appConfig.timezone,
                  }).format(new Date(hospital.helpline_verified_at))}
                </time>
              </p>
            ) : null}
          </div>
        ) : (
          <p className={styles.description}>
            {hospital?.is_demo ? messages.helplineDemo : messages.helplineUnknown}
          </p>
        )}
      </Card>
    </section>
  );
}
