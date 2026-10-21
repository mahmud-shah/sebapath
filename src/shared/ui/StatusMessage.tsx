import type { HTMLAttributes, ReactNode } from 'react';

import styles from './StatusMessage.module.css';

type StatusMessageProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'role' | 'aria-live' | 'aria-atomic'
> & {
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: 'info' | 'success' | 'warning' | 'error';
  live?: 'off' | 'polite' | 'assertive';
  headingLevel?: 2 | 3 | 4;
};

export function StatusMessage({
  title,
  description,
  action,
  tone = 'info',
  live = 'off',
  headingLevel = 2,
  className,
  ...props
}: StatusMessageProps) {
  const Heading = headingLevel === 2 ? 'h2' : headingLevel === 3 ? 'h3' : 'h4';

  const role = live === 'assertive' ? 'alert' : live === 'polite' ? 'status' : undefined;

  return (
    <div
      {...props}
      role={role}
      aria-live={live}
      aria-atomic={live === 'off' ? undefined : true}
      data-tone={tone}
      className={[styles.message, className].filter(Boolean).join(' ')}
    >
      <Heading className={styles.title}>{title}</Heading>

      {description ? <p className={styles.description}>{description}</p> : null}

      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
