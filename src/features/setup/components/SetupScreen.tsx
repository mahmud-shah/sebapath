import type { ReactNode } from 'react';

import type { Messages } from '@/shared/i18n/types';
import { Card } from '@/shared/ui/Card';
import { Container } from '@/shared/ui/Container';

import styles from './SetupScreen.module.css';

type SetupScreenProps = Readonly<{
  messages: Messages['setup'];
  controls?: ReactNode;
}>;

export function SetupScreen({ messages, controls }: SetupScreenProps) {
  return (
    <main className={styles.page}>
      <Container>
        <div className={styles.content}>
          <header className={styles.header}>
            <p className={styles.brand}>{messages.brand}</p>
            {controls}
          </header>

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

          <footer className={styles.footer}>
            <p>{messages.privacy}</p>
          </footer>
        </div>
      </Container>
    </main>
  );
}
