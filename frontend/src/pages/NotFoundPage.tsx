import { HomeIcon } from '../components/icons/Icons'
import { EmptyState } from '../components/ui/EmptyState'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import styles from './NotFoundPage.module.css'

export function NotFoundPage() {
  useDocumentTitle('Página no encontrada')

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Error 404"
        title="Página no encontrada"
        description="La ruta solicitada no existe o cambió de ubicación."
      />
      <Panel title="Contenido no disponible">
        <EmptyState
          badge="404"
          titleAs="h2"
          title="No encontramos esta página"
          description="Verifique la dirección o regrese al inicio para continuar desde el contexto de las unidades."
          icon={<HomeIcon />}
          action={<LinkButton to="/">Volver al inicio</LinkButton>}
        />
      </Panel>
    </div>
  )
}
