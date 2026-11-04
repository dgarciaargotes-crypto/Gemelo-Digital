import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

import { cx } from '../../utils/cx'
import styles from './Field.module.css'

interface FieldShellProps {
  label: string
  hint?: string
  error?: string
  required?: boolean
  suffix?: string
  className?: string
  children: (props: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}

function FieldShell({
  label,
  hint,
  error,
  required,
  suffix,
  className,
  children,
}: FieldShellProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx(styles.field, error ? styles.hasError : undefined, className)}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {required ? (
          <span className={styles.required} aria-hidden="true">
            {' '}
            *
          </span>
        ) : (
          <span className={styles.optional}> (opcional)</span>
        )}
      </label>
      <div className={styles.control}>
        {children({ id, describedBy, invalid: Boolean(error) })}
        {suffix ? (
          <span className={styles.suffix} aria-hidden="true">
            {suffix}
          </span>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

type Common = { label: string; hint?: string; error?: string; suffix?: string; className?: string }

export function TextField({
  label,
  hint,
  error,
  suffix,
  className,
  required,
  ...input
}: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell {...{ label, hint, error, suffix, className, required }}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          className={cx(styles.input, suffix ? styles.withSuffix : undefined)}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          {...input}
        />
      )}
    </FieldShell>
  )
}

export function SelectField({
  label,
  hint,
  error,
  className,
  required,
  children,
  ...select
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell {...{ label, hint, error, className, required }}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          className={styles.input}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          {...select}
        >
          {children}
        </select>
      )}
    </FieldShell>
  )
}

export function TextAreaField({
  label,
  hint,
  error,
  className,
  required,
  ...textarea
}: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell {...{ label, hint, error, className, required }}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          className={cx(styles.input, styles.textarea)}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          {...textarea}
        />
      )}
    </FieldShell>
  )
}
