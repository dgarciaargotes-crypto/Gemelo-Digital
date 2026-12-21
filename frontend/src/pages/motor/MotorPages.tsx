import { useMemo } from 'react'
import { MotorKindIcon } from '../../features/assets/MotorKindIcon'
import { Link, Navigate, useParams } from 'react-router-dom'

import {
  CheckIcon,
  CubeIcon,
  DocumentIcon,
  SettingsIcon,
  UnitIcon,
} from '../../components/icons/Icons'
import { Alert } from '../../components/ui/Alert'
import { PageHeader } from '../../components/ui/PageHeader'
import type { AssetDetail } from '../../features/assets/types'
import { AssistantCard } from '../../features/assistant/AssistantCard'
import { useResource } from '../../features/assets/useResource'
import { DocumentFolder } from '../../features/documents/folder/DocumentFolder'
import { electricalReportsApi } from '../../features/electricalReports/api'
import { MotorElectricalReports } from '../../features/electricalReports/MotorElectricalReports'
import { drawingForAsset } from '../../features/motorModel/models'
import { testsApi } from '../../features/tests/api'
import { TestHistory } from '../../features/tests/TestHistory'
import type { TestCategory } from '../../features/tests/types'
import { vibrationReportsApi } from '../../features/vibrationReports/api'
import { VibrationReadings } from '../../features/vibrationReports/VibrationReadings'
import { GenerateReportButton } from '../../features/generatedReports/GenerateReportDialog'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { NotFoundPage } from '../NotFoundPage'
import styles from './Motor.module.css'
import { TEST_CATEGORY_ROUTES, motorCrumbs } from './motorRoutes'
import { MotorLoader, OptionCard } from './motorShared'

// --- Menú del motor ---------------------------------------------------------------

function MotorHub({ asset }: { asset: AssetDetail }) {
  useDocumentTitle(asset.name)
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow={`Motor · ${asset.unit.name}`}
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Elija qué desea consultar."
        breadcrumbs={motorCrumbs(asset)}
      />
      {asset.status === 'retired' ? (
        <Alert tone="info" title="Motor retirado">
          Su documentación y sus pruebas se conservan para consulta.
        </Alert>
      ) : null}
      <nav className={styles.options} aria-label={`Opciones del motor ${asset.name}`}>
        <OptionCard
          to={`/motores/${asset.id}/documentacion`}
          title="Consultar documentación"
          description="Carpeta con los archivos del motor: arrastre y suelte, y ábralos en el visor."
          icon={<DocumentIcon />}
        />
        <OptionCard
          to={`/motores/${asset.id}/pruebas`}
          title="Consultar pruebas realizadas"
          description="Historial de pruebas eléctricas, de vibraciones y termográficas, con informes y mediciones."
          icon={<CheckIcon />}
        />
        {drawingForAsset(asset) ? (
          <OptionCard
            to={`/motores/${asset.id}/modelo-3d`}
            title="Ver modelo 3D"
            description="Motor en 3D según su plano, en funcionamiento, con parámetros simulados y sus gráficas."
            icon={<CubeIcon />}
          />
        ) : null}
      </nav>
      <div className={styles.secondaryLinks}>
        <Link to={`/inventario/${asset.id}`}>
          Registro de inventario (alias, ciclo de vida y auditoría)
        </Link>
      </div>
    </div>
  )
}

export function MotorHubPage() {
  return <MotorLoader>{(asset) => <MotorHub asset={asset} />}</MotorLoader>
}

// --- Documentación técnica --------------------------------------------------------

function MotorDocumentation({ asset, refresh }: { asset: AssetDetail; refresh: () => void }) {
  useDocumentTitle(`Documentación · ${asset.name}`)
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Documentación técnica"
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Carpeta del motor: arrastre aquí los archivos (o carpetas completas) y quedan guardados tal cual. Doble clic para abrir; puede tener varios archivos abiertos en pestañas."
        breadcrumbs={motorCrumbs(asset, [{ label: 'Documentación' }])}
      />
      <DocumentFolder asset={asset} onChanged={refresh} />
    </div>
  )
}

export function MotorDocumentationPage() {
  return (
    <MotorLoader>
      {(asset, refresh) => <MotorDocumentation asset={asset} refresh={refresh} />}
    </MotorLoader>
  )
}

// --- Pruebas realizadas -----------------------------------------------------------

function useCategoryCounts(assetId: string) {
  return useResource(async (signal) => {
    const totals = await Promise.all(
      (['electrical', 'vibration', 'thermography', 'other'] as TestCategory[]).map((category) =>
        testsApi
          .list(assetId, { category, page_size: 1 }, signal)
          .then((list) => [category, list.total] as const),
      ),
    )
    const [reports, vibration] = await Promise.all([
      electricalReportsApi.listForAsset(assetId, signal),
      // Lecturas del informe de vibraciones (software o DEMO); si falla, cuenta cero.
      vibrationReportsApi.listForAsset(assetId, signal).catch(() => ({ total: 0 })),
    ])
    return {
      ...(Object.fromEntries(totals) as Record<TestCategory, number>),
      reports: reports.total,
      vibrationReadings: vibration.total,
    }
  }, assetId)
}

const HISTORY_LINKS = [
  {
    slug: 'todas',
    title: 'Todas las pruebas',
    description: 'Las tres categorías juntas, con filtros por tipo, fecha, estado y responsable.',
  },
  {
    slug: 'evaluaciones',
    title: 'Evaluaciones técnicas',
    description: 'Resultado, hallazgos, clasificación y referencias normativas de cada prueba.',
  },
  {
    slug: 'historial',
    title: 'Historial cronológico',
    description: 'Pruebas, aprobaciones y evaluaciones del motor, ordenadas por fecha.',
  },
]

function vibrationLabel(readings: number, manual: number | undefined): string {
  const text = `${readings} ${readings === 1 ? 'informe de vibraciones' : 'informes de vibraciones'}`
  return manual ? `${text} · ${countLabel(manual)}` : text
}

function countLabel(count: number | undefined): string | undefined {
  if (count === undefined) return undefined
  return count === 0 ? 'Sin pruebas registradas' : `${count} ${count === 1 ? 'prueba' : 'pruebas'}`
}

function MotorTests({ asset }: { asset: AssetDetail }) {
  useDocumentTitle(`Pruebas · ${asset.name}`)
  const counts = useCategoryCounts(asset.id)
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Pruebas realizadas"
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Elija la categoría de evaluación de condición."
        breadcrumbs={motorCrumbs(asset, [{ label: 'Pruebas realizadas' }])}
      />
      <nav className={styles.options3} aria-label="Categorías de pruebas">
        {TEST_CATEGORY_ROUTES.map((item) => (
          <OptionCard
            key={item.slug}
            to={`/motores/${asset.id}/pruebas/${item.slug}`}
            title={item.title}
            description={item.description}
            meta={
              item.category === 'electrical'
                ? counts.data
                  ? counts.data.reports
                    ? `${counts.data.reports} ${counts.data.reports === 1 ? 'informe' : 'informes'} cargados`
                    : 'Sin informe cargado'
                  : undefined
                : item.category === 'vibration' && counts.data?.vibrationReadings
                  ? vibrationLabel(counts.data.vibrationReadings, counts.data.vibration)
                  : countLabel(counts.data?.[item.category])
            }
            icon={
              item.category === 'electrical' ? (
                <SettingsIcon />
              ) : item.category === 'vibration' ? (
                <UnitIcon />
              ) : (
                <DocumentIcon />
              )
            }
          />
        ))}
      </nav>
      <AssistantCard />
      {counts.data?.other ? (
        <div className={styles.secondaryLinks}>
          <Link to={`/motores/${asset.id}/pruebas/otras`}>Otras pruebas ({counts.data.other})</Link>
        </div>
      ) : null}
      <nav className={styles.consults} aria-label="Historial técnico del motor">
        <h2 className={styles.consultsTitle}>Historial técnico</h2>
        <ul className={styles.consultList}>
          {HISTORY_LINKS.map((item) => (
            <li key={item.slug}>
              <Link className={styles.consult} to={`/motores/${asset.id}/pruebas/${item.slug}`}>
                <span className={styles.consultName}>{item.title}</span>
                <span className={styles.consultText}>{item.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

export function MotorTestsPage() {
  return <MotorLoader>{(asset) => <MotorTests asset={asset} />}</MotorLoader>
}

function MotorTestCategory({ asset, slug }: { asset: AssetDetail; slug: string }) {
  const route =
    TEST_CATEGORY_ROUTES.find((item) => item.slug === slug) ??
    (slug === 'otras'
      ? { slug, category: 'other' as TestCategory, title: 'Otras pruebas', description: '' }
      : null)
  useDocumentTitle(route ? `${route.title} · ${asset.name}` : 'Pruebas')
  const motorRef = useMemo(() => ({ id: asset.id, name: asset.name }), [asset.id, asset.name])
  if (!route) return <NotFoundPage />
  if (route.category === 'electrical') {
    return (
      <div className={styles.page}>
        <PageHeader
          eyebrow={route.title}
          title={asset.name}
          icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
          description="Resultados tomados del informe consolidado de la unidad: datos de placa, ensayos OFF-LINE y ON-LINE, tablas, tendencias y espectros. Use el candado para corregir o comparar datos."
          breadcrumbs={motorCrumbs(asset, [
            { label: 'Pruebas realizadas', to: `/motores/${asset.id}/pruebas` },
            { label: route.title },
          ])}
          actions={
            <GenerateReportButton
              label="Generar informe de este motor"
              unitCode={asset.unit.code}
              unitName={asset.unit.name}
              initialKind="electrical"
              motor={motorRef}
            />
          }
        />
        <MotorElectricalReports asset={asset} />
      </div>
    )
  }
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow={route.title}
        title={asset.name}
        icon={<MotorKindIcon name={asset.name} family={asset.equipment_family} />}
        description="Registros históricos de esta categoría, del más reciente al más antiguo. Abra uno para ver sus informes, mediciones y estado de revisión."
        breadcrumbs={motorCrumbs(asset, [
          { label: 'Pruebas realizadas', to: `/motores/${asset.id}/pruebas` },
          { label: route.title },
        ])}
        actions={
          route.category === 'vibration' ? (
            <GenerateReportButton
              label="Generar informe de este motor"
              unitCode={asset.unit.code}
              unitName={asset.unit.name}
              initialKind="vibration"
              motor={motorRef}
            />
          ) : undefined
        }
      />
      {route.category === 'vibration' ? <VibrationReadings asset={asset} /> : null}
      <TestHistory asset={asset} fixedCategory={route.category} />
    </div>
  )
}

export function MotorTestCategoryPage() {
  const { categoria = '' } = useParams()
  return (
    <MotorLoader>{(asset) => <MotorTestCategory asset={asset} slug={categoria} />}</MotorLoader>
  )
}

/** Enlaces anteriores (`/inventario/:id?tab=…`) llevan a las rutas nuevas. */
export function LegacyTabRedirect({ assetId, tab }: { assetId: string; tab: string }) {
  return (
    <Navigate
      replace
      to={tab === 'pruebas' ? `/motores/${assetId}/pruebas` : `/motores/${assetId}/documentacion`}
    />
  )
}
