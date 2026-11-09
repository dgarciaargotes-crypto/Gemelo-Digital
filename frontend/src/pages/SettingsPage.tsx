import { CheckIcon, ExternalLinkIcon } from '../components/icons/Icons'
import { LinkButton } from '../components/ui/LinkButton'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel } from '../components/ui/Panel'
import { SystemStatusCard } from '../components/ui/SystemStatusCard'
import { ThemeSelector } from '../components/ui/ThemeSelector'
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
  'Incluido: inventario de motores, documentos originales con PDF.js y PRUEBA_MOTOR (catálogo, registro, mediciones, series, evidencias y revisión).',
  'En construcción: vibraciones y termografías (Hito 3C) e historial técnico con evaluaciones y normas (Hito 3D).',
  'No incluido: ficha técnica extensible DATA_MOTOR, tendencias, IA y autenticación.',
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

      <Panel
        title="Catálogo de pruebas"
        description="Tipos de prueba y parámetros de PRUEBA_MOTOR. Se amplía sin cambiar el software."
      >
        <LinkButton to="/configuracion/pruebas" variant="secondary">
          Administrar catálogo de pruebas
        </LinkButton>
      </Panel>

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
  )
}
