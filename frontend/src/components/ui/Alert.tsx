import { cx } from '../../utils/cx'
import styles from './Alert.module.css'
import { AlertIcon, CheckIcon, InfoIcon } from '../icons/Icons'
import type { ReactNode } from 'react'

interface AlertProps {
  tone?: 'info' | 'error' | 'success'
  title: string
  children?: ReactNode
  action?: ReactNode
}

export function Alert({ tone = 'info', title, children, action }: AlertProps) {
  const Icon = tone === 'error' ? AlertIcon : tone === 'success' ? CheckIcon : InfoIcon

  return (
    <div className={cx(styles.alert, styles[tone])} role={tone === 'error' ? 'alert' : 'status'}>
      <span className={styles.icon} aria-hidden="true">
        <Icon />
      </span>
      <div className={styles.content}>
        <p className={styles.title}>{title}</p>
        {children ? <div className={styles.text}>{children}</div> : null}
      </div>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}
