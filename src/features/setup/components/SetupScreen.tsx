import type { ReactNode } from 'react';

import type { Messages } from '@/shared/i18n/types';
import { Card } from '@/shared/ui/Card';
import { PageShell } from '@/shared/ui/PageShell';

import styles from './SetupScreen.module.css';

type SetupScreenProps = Readonly<{
  messages: Messages['setup'];
  navigation: Messages['navigation'];
  controls?: ReactNode;
}>;

export function SetupScreen({ messages, navigation, controls }: SetupScreenProps) {
  return (
    <PageShell
      brand={messages.brand}
      navigation={navigation}
      controls={controls}
      footer={<p>{messages.privacy}</p>}
      width="reading"
    >
      <div className={styles.introduction}>
        <h1 className={styles.heading}>{messages.heading}</h1>
        <p className={styles.description}>{messages.description}</p>
      </div>

      <section aria-labelledby="setup-notice-heading">
        <Card tone="notice">
          <h2 id="setup-notice-heading" className={styles.noticeHeading}>
            {messages.status}
          </h2>
          <p className={styles.noticeText}>{messages.notice}</p>
        </Card>
      </section>
    </PageShell>
  );
}
