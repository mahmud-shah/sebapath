'use client';

import { appConfig } from '@/shared/config/app';
import { paymentsConfig } from '@/shared/config/payments';
import { getTestTrustMessages } from '@/shared/i18n/get-test-trust-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import { getTestPriceStatus } from '../utils/get-test-price-status';
import detailStyles from './TestDetail.module.css';
import styles from './TestInstructions.module.css';

type TestPriceDetailsProps = Readonly<{
  test: Pick<PublicTestDetail, 'cost_type' | 'cost_amount' | 'price_source' | 'price_verified_at'>;
  isDemo: boolean;
}>;

export function TestPriceDetails({ test, isDemo }: TestPriceDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestTrustMessages(locale);
  const price = getTestPriceStatus(test, isDemo);

  const category =
    test.cost_type === 'free'
      ? messages.free
      : test.cost_type === 'subsidized'
        ? messages.subsidized
        : messages.paid;

  return (
    <section>
      <Card>
        <h2 className={detailStyles.sectionHeading}>{messages.priceHeading}</h2>

        {price.status === 'demo' ? (
          <p className={styles.description}>{messages.demoPrice}</p>
        ) : price.status === 'unknown' ? (
          <p className={styles.description}>{messages.unknownPrice}</p>
        ) : (
          <div className={detailStyles.stack}>
            <div>
              <Badge tone={price.status === 'verified' ? 'success' : 'warning'}>
                {price.status === 'verified' ? messages.verifiedPrice : messages.unverifiedPrice}
              </Badge>
            </div>

            <dl className={detailStyles.facts}>
              <div className={detailStyles.fact}>
                <dt>{messages.recordedAmount}</dt>
                <dd>
                  {new Intl.NumberFormat(locale, {
                    style: 'currency',
                    currency: paymentsConfig.currency,
                    maximumFractionDigits: paymentsConfig.maximumFractionDigits,
                  }).format(price.amount)}
                </dd>
              </div>

              <div className={detailStyles.fact}>
                <dt>{messages.costType}</dt>
                <dd>{category}</dd>
              </div>

              {price.status === 'verified' ? (
                <>
                  <div className={detailStyles.fact}>
                    <dt>{messages.source}</dt>
                    <dd>{price.source}</dd>
                  </div>

                  <div className={detailStyles.fact}>
                    <dt>{messages.verifiedAt}</dt>
                    <dd>
                      <time dateTime={price.verifiedAt}>
                        {new Intl.DateTimeFormat(locale, {
                          dateStyle: 'medium',
                          timeZone: appConfig.timezone,
                        }).format(new Date(price.verifiedAt))}
                      </time>
                    </dd>
                  </div>
                </>
              ) : null}
            </dl>

            {price.status === 'unverified' ? (
              <p className={styles.description}>{messages.unverifiedDescription}</p>
            ) : null}
          </div>
        )}
      </Card>
    </section>
  );
}
