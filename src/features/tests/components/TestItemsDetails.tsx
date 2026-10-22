'use client';

import { getLocalizedText } from '@/shared/i18n/get-localized-text';
import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';
import { getTestInstructionsMessages } from '@/shared/i18n/get-test-instructions-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';

import type { PublicTestDetail } from '../types/public-test-detail';
import detailStyles from './TestDetail.module.css';
import styles from './TestInstructions.module.css';

type TestItemsDetailsProps = Readonly<{
  links: PublicTestDetail['checklist_links'];
}>;

export function TestItemsDetails({ links }: TestItemsDetailsProps) {
  const { locale } = usePreferences();
  const messages = getTestInstructionsMessages(locale);
  const detailMessages = getTestDetailMessages(locale);

  const items = links.flatMap((link) => (link.item === null ? [] : [link.item]));

  return (
    <section>
      <Card>
        <h2 className={detailStyles.sectionHeading}>{messages.itemsHeading}</h2>

        {items.length > 0 ? (
          <ul className={styles.list}>
            {items.map((item) => {
              const name = getLocalizedText(item.name_bn, item.name_en, locale);
              const description = getLocalizedText(
                item.description_bn,
                item.description_en,
                locale,
              );

              return (
                <li key={item.item_id}>
                  <p lang={name?.lang ?? locale} className={styles.itemName}>
                    {name?.text ?? detailMessages.unknown}
                  </p>

                  {description ? (
                    <p lang={description.lang} className={styles.description}>
                      {description.text}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.description}>{messages.itemsUnavailable}</p>
        )}
      </Card>
    </section>
  );
}
