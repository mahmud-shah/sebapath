'use client';

import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { getTestInstructionsMessages } from '@/shared/i18n/get-test-instructions-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import detailStyles from './TestDetail.module.css';
import styles from './TestInstructions.module.css';

type TestPreparationDetailsProps = Readonly<{
  fastingRequired: boolean | null;
  preparations: PublicTestDetail['preparations'];
}>;

export function TestPreparationDetails({
  fastingRequired,
  preparations,
}: TestPreparationDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestInstructionsMessages(locale);
  const detailMessages = getTestDetailMessages(locale);

  const fastingLabel =
    fastingRequired === null
      ? detailMessages.unknown
      : fastingRequired
        ? messages.yes
        : messages.no;

  return (
    <section>
      <Card>
        <h2 className={detailStyles.sectionHeading}>{messages.preparationHeading}</h2>

        <dl className={detailStyles.facts}>
          <div className={detailStyles.fact}>
            <dt>{messages.fastingRequired}</dt>
            <dd>{fastingLabel}</dd>
          </div>
        </dl>

        {preparations.length > 0 ? (
          <ol className={styles.list}>
            {preparations.map((preparation) => {
              const instruction = getLocalizedText(
                preparation.instruction_bn,
                preparation.instruction_en,
                locale,
              );

              return (
                <li key={preparation.preparation_id} lang={instruction?.lang ?? locale}>
                  {instruction?.text ?? detailMessages.unknown}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className={styles.description}>{messages.preparationUnavailable}</p>
        )}

        <p className={styles.notice}>{messages.preparationReminder}</p>
      </Card>
    </section>
  );
}
