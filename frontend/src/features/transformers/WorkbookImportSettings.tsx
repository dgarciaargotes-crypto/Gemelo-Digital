import { Panel } from '../../components/ui/Panel'
import { useResource } from '../assets/useResource'
import { transformersApi } from './api'
import { fmtDay } from './format'
import { ImportWorkbookButton } from './ImportWorkbookButton'
import styles from './Transformers.module.css'

/**
 * Importación de la hoja de vida en Excel, desde Configuración (pedido del usuario del
 * 2026-12-27): ya no está en la página del transformador.
 */
export function WorkbookImportSettings() {
  const list = useResource((signal) => transformersApi.list(signal), 'transformers-settings')
  const items = list.data?.items ?? []
  return (
    <Panel
      title="Hoja de vida de los transformadores (Excel)"
      description="Importe el libro .xlsx de cada transformador. Reemplaza las muestras de la importación anterior; las pruebas añadidas en la aplicación se conservan."
    >
      {list.error ? <p>{list.error}</p> : null}
      {list.loading && !list.data ? <p>Cargando transformadores…</p> : null}
      <ul className={styles.importList}>
        {items.map((t) => (
          <li key={t.id}>
            <span className={styles.importName}>
              <strong>{t.name}</strong>
              <small>
                {t.sample_count} {t.sample_count === 1 ? 'muestra' : 'muestras'}
                {t.last_date ? ` · última del ${fmtDay(t.last_date)}` : ''}
              </small>
            </span>
            <ImportWorkbookButton transformerId={t.id} name={t.name} onImported={list.reload} />
          </li>
        ))}
      </ul>
    </Panel>
  )
}
