import { CheckIcon, ExternalLinkIcon } from '../components/icons/Icons'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { SystemStatusCard } from '../components/ui/SystemStatusCard'
import { ThemeSelector } from '../components/ui/ThemeSelector'
import { AssistantCard } from '../features/assistant/AssistantCard'
import { AnnexLabelsSetting } from '../features/electricalReports/AnnexLabelsSetting'
import { WorkbookImportSettings } from '../features/transformers/WorkbookImportSettings'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { API_BASE_LABEL, API_DOCS_URL } from '../services/api'
import styles from './SettingsPage.module.css'

const ACCESSIBILITY_ITEMS = [
  {
    title: 'Tema automático o explícito',
    description:
      'El modo Automático sigue prefers-color-scheme; Claro y Oscuro se aplican y persisten de inmediato.',
  },
  {
    title: 'Movimiento reducido',
    description:
      'Las transiciones respetan prefers-reduced-motion y no son necesarias para comprender la interfaz.',
  },
  {
    title: 'Teclado y foco visible',
    description:
      'La navegación es operable con teclado; el menú móvil cierra con Esc y devuelve el foco al control de apertura.',
  },
  {
    title: 'Objetivos táctiles y contraste',
    description:
      'Los controles principales mantienen un área mínima de 44 px y las combinaciones de color buscan WCAG AA.',
  },
]

const PHASE_SCOPE = [
  'Incluido: selección de unidad y motor, documentación técnica con datos de placa y tablas, biblioteca con arrastrar y soltar, visor PDF e imágenes, y PRUEBA_MOTOR por categoría.',
  'Pendiente: historial técnico con evaluaciones y referencias normativas (Hito 3D).',
  'No incluido: tendencias, IA, extracción automática de documentos y autenticación.',
]

export function SettingsPage() {
  useDocumentTitle('Configuración')

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Sistema"
        title="Configuración"
        description="Preferencias de apariencia y verificación técnica de la conexión con la API local."
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Configuración' }]}
      />

      <Panel
        title="Apariencia"
        description="La preferencia se guarda en este navegador y se aplica antes del primer pintado."
      >
        <ThemeSelector />
      </Panel>

      {/* Línea divisoria entre los recuadros (pedido del usuario del 2026-12-30). */}
      <div className="section-divider">
        {/* Único acceso al asistente (pedido del usuario del 2026-12-27). */}
        <AssistantCard />
      </div>

      <div className="section-divider">
        <AnnexLabelsSetting />
      </div>

      <div className="section-divider">
        <WorkbookImportSettings />
      </div>

      <div className="section-divider">
        <Panel
          title="Conexión con la API"
          description="Estado en vivo del backend FastAPI y de la base de datos SQLite."
        >
          <SystemStatusCard />

          <dl className={styles.connection}>
            <div>
              <dt>Dirección base</dt>
              <dd>
                <code>{API_BASE_LABEL}</code>
              </dd>
            </div>
            <div>
              <dt>Documentación OpenAPI</dt>
              <dd>
                <a href={API_DOCS_URL} target="_blank" rel="noreferrer noopener">
                  Abrir documentación de la API <ExternalLinkIcon aria-hidden="true" />
                  <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
                </a>
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      <div className="section-divider">
        <Panel
          title="Catálogos"
          description="Tipos de prueba y parámetros de PRUEBA_MOTOR, y atributos técnicos de DATA_MOTOR. Se amplían sin cambiar el software."
        >
          <LinkButton to="/configuracion/pruebas" variant="secondary">
            Administrar catálogo de pruebas
          </LinkButton>{' '}
          <LinkButton to="/configuracion/atributos" variant="secondary">
            Administrar atributos técnicos (DATA_MOTOR)
          </LinkButton>{' '}
          <LinkButton to="/configuracion/normas" variant="secondary">
            Normas y clasificaciones de evaluación
          </LinkButton>
        </Panel>
      </div>

      <div className="section-divider">
        <Panel
          title="Accesibilidad y comportamiento"
          description="Reglas aplicadas en esta base y verificables con las pruebas del proyecto."
        >
          <ul className={styles.checkList}>
            {ACCESSIBILITY_ITEMS.map((item) => (
              <li key={item.title}>
                <CheckIcon aria-hidden="true" />
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="section-divider">
        <Panel
          title="Alcance actual"
          description="Límites explícitos para evitar presentar módulos o datos que aún no existen."
        >
          <ul className={styles.scopeList}>
            {PHASE_SCOPE.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
