import { Panel } from '../../components/ui/Panel'
import { setAnnexLabels, useAnnexLabels } from './annexLabels'
import styles from './ElectricalReports.module.css'

/** Interruptor de Configuración para mostrar u ocultar los rótulos «Anexo» del informe eléctrico. */
export function AnnexLabelsSetting() {
  const show = useAnnexLabels()
  return (
    <Panel
      title="Informe eléctrico de los motores"
      description="Muestra u oculta los rótulos «Anexo 1.1», «Anexo 2.4.1» y similares del informe de la contratista en los títulos, las pestañas y las gráficas. Por defecto están ocultos."
    >
      <label className={styles.switch}>
        <input
          type="checkbox"
          role="switch"
          checked={show}
          onChange={(event) => setAnnexLabels(event.target.checked)}
        />
        <span className={styles.switchTrack} aria-hidden="true">
          <span className={styles.switchThumb} />
        </span>
        <span>{show ? 'Rótulos «Anexo» visibles' : 'Mostrar los rótulos «Anexo»'}</span>
      </label>
    </Panel>
  )
}
