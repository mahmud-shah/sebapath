import type { HTMLAttributes } from 'react';

import styles from './Badge.module.css';

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: 'neutral' | 'success' | 'warning' | 'error';
};

export function Badge({ children, className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      {...props}
      data-tone={tone}
      className={[styles.badge, className].filter(Boolean).join(' ')}
    >
      {children}
    </span>
  );
}
