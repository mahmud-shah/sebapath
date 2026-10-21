import type { ReactNode } from 'react';

import { navigationConfig } from '@/shared/config/navigation';
import type { Messages } from '@/shared/i18n/types';

import { AppHeader } from './AppHeader';
import { Container } from './Container';
import styles from './PageShell.module.css';
import { SkipLink } from './SkipLink';

type PageShellProps = Readonly<{
  brand: string;
  navigation: Messages['navigation'];
  children: ReactNode;
  controls?: ReactNode;
  footer?: ReactNode;
  width?: 'reading' | 'wide';
}>;

export function PageShell({
  brand,
  navigation,
  children,
  controls,
  footer,
  width = 'wide',
}: PageShellProps) {
  return (
    <div className={styles.shell} data-width={width}>
      <SkipLink targetId={navigationConfig.mainContentId} label={navigation.skipToContent} />

      <Container className={styles.container}>
        <AppHeader
          brand={brand}
          homeHref={navigationConfig.homeHref}
          homeLabel={navigation.home}
          controls={controls}
        />
      </Container>

      <main id={navigationConfig.mainContentId} tabIndex={-1} className={styles.main}>
        <Container className={styles.container}>{children}</Container>
      </main>

      {footer ? (
        <footer className={styles.footer}>
          <Container className={styles.container}>{footer}</Container>
        </footer>
      ) : null}
    </div>
  );
}
