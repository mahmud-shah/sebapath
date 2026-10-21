import type { HTMLAttributes } from 'react';

import styles from './Card.module.css';

type CardProps = HTMLAttributes<HTMLDivElement> & {
  tone?: 'default' | 'notice';
};

export function Card({ children, className, tone = 'default', ...props }: CardProps) {
  return (
    <div {...props} data-tone={tone} className={[styles.card, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}
