import type { ComponentPropsWithRef } from 'react';

import styles from './Input.module.css';

type InputProps = Omit<ComponentPropsWithRef<'input'>, 'children' | 'id' | 'type'> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  type?:
    | 'text'
    | 'search'
    | 'email'
    | 'password'
    | 'number'
    | 'tel'
    | 'url'
    | 'date'
    | 'time'
    | 'datetime-local';
};

export function Input({
  id,
  label,
  hint,
  error,
  type = 'text',
  className,
  'aria-describedby': externalDescription,
  'aria-invalid': externalInvalid,
  ...props
}: InputProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  const descriptionIds = [...(externalDescription?.split(/\s+/) ?? []), hintId, errorId].filter(
    (value): value is string => Boolean(value),
  );

  const describedBy = [...new Set(descriptionIds)].join(' ') || undefined;

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>

      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}

      <input
        {...props}
        id={id}
        type={type}
        aria-describedby={describedBy}
        aria-invalid={error ? true : externalInvalid}
        className={[styles.input, className].filter(Boolean).join(' ')}
      />

      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
