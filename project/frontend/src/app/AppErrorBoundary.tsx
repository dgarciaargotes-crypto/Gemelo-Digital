import { Component, type ErrorInfo, type ReactNode } from 'react'

import { Button } from '../components/ui/Button'
import styles from './AppErrorBoundary.module.css'

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  hasError: boolean
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Error de interfaz no controlado', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.page} role="alert">
          <div className={styles.card}>
            <p className={styles.eyebrow}>Error de interfaz</p>
            <h1 className={styles.title}>No fue posible mostrar esta pantalla</h1>
            <p className={styles.text}>
              Recargue la página para volver a intentarlo. Si el problema continúa, revise la
              consola del navegador y el estado de la API.
            </p>
            <Button onClick={() => window.location.reload()}>Recargar la página</Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
