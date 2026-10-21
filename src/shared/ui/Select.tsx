import type { SelectHTMLAttributes } from 'react';

import styles from './Select.module.css';

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & {
  id: string;
  label: string;
};

export function Select({ children, className, id, label, ...props }: SelectProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>

      <select {...props} id={id} className={[styles.select, className].filter(Boolean).join(' ')}>
        {children}
      </select>
    </div>
  );
}
