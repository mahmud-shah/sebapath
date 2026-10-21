'use client';

import styles from './SkipLink.module.css';

type SkipLinkProps = Readonly<{
  targetId: string;
  label: string;
}>;

export function SkipLink({ targetId, label }: SkipLinkProps) {
  return (
    <a
      href={`#${targetId}`}
      className={styles.link}
      onClick={() => {
        document.getElementById(targetId)?.focus();
      }}
    >
      {label}
    </a>
  );
}
