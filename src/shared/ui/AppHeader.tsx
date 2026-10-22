import Link from 'next/link';
import type { ReactNode } from 'react';

import styles from './AppHeader.module.css';

type AppHeaderProps = Readonly<{
  brand: string;
  homeHref: string;
  homeLabel: string;
  controls?: ReactNode;
}>;

export function AppHeader({ brand, homeHref, homeLabel, controls }: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <Link
        href={homeHref}
        prefetch={false}
        aria-label={`${brand}: ${homeLabel}`}
        className={styles.brand}
      >
        {brand}
      </Link>

      {controls}
    </header>
  );
}
