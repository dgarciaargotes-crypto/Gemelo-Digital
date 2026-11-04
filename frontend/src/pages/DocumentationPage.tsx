import { DocumentIcon, ExternalLinkIcon } from '../components/icons/Icons'
import { Alert } from '../components/ui/Alert'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { API_DOCS_URL } from '../services/api'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import styles from './DocumentationPage.module.css'

const REPOSITORY_DOCUMENTS = [
  {
    path: 'README.md',
    description: 'Inicio rápido, estado del proyecto y criterios de ejecución.',
  },
  {
    path: 'spec.md',
    description: 'Requisitos, prioridades y criterios de aceptación del producto.',
  },
  {
    path: 'docs/architecture/ARCHITECTURE.md',
    description: 'Arquitectura implementada en la Fase 1 y límites del alcance.',
  },
  {
    path: 'docs/UI_DESIGN_SYSTEM.md',
    description: 'Identidad visual GECELCA Brand Spec 1.0 y reglas de interfaz.',
  },
  {
    path: 'docs/DEVELOPMENT.md',
    description: 'Preparación del entorno, comandos y ejecución de pruebas.',
  },
  {
    path: 'docs/validation/PHASE_1_VALIDATION.md',
    description: 'Evidencia de validación, resultados y limitaciones conocidas.',
  },
]

export function DocumentationPage() {
  useDocumentTitle('Documentación')

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Recursos"
        title="Documentación"
        description="Acceso a la documentación del proyecto. La consulta documental dentro de la aplicación se habilitará en una fase posterior."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Documentación' }]}
      />

      <Alert tone="info" title="Módulo documental pendiente">
        La Fase 1 no carga documentos de planta ni implementa el visor PDF.js. Los documentos
        originales se conservarán sin modificación cuando se habilite el módulo documental.
      </Alert>

      <Panel title="Estado del módulo">
        <EmptyState
          badge="Pendiente"
          title="Consulta documental en la aplicación"
          description="La futura sección permitirá navegar documentos originales, metadatos, versiones y previsualizaciones con PDF.js. Mientras tanto, la documentación del proyecto permanece en el repositorio."
          icon={<DocumentIcon />}
        />
      </Panel>

      <Panel
        title="Documentación disponible en el repositorio"
        description="Archivos de referencia para el desarrollo y la validación de la Fase 1."
      >
        <ul className={styles.documentList}>
          {REPOSITORY_DOCUMENTS.map((document) => (
            <li key={document.path}>
              <code className={styles.documentPath}>{document.path}</code>
              <span className={styles.documentDescription}>{document.description}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="Documentación de la API"
        description="OpenAPI generado por FastAPI. Requiere que el backend esté en ejecución."
      >
        <p className={styles.apiText}>
          El contrato interactivo de la API está disponible en la instancia local del backend.
        </p>
        <a
          className={styles.externalLink}
          href={API_DOCS_URL}
          target="_blank"
          rel="noreferrer noopener"
        >
          Abrir documentación OpenAPI <ExternalLinkIcon aria-hidden="true" />
          <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
        </a>
        <code className={styles.apiUrl}>{API_DOCS_URL}</code>
      </Panel>
    </div>
  )
}
