import { Link, Navigate, useParams } from 'react-router-dom'

import { CheckIcon, DocumentIcon, SettingsIcon, UnitIcon } from '../../components/icons/Icons'
import { Alert } from '../../components/ui/Alert'
import { LinkButton } from '../../components/ui/LinkButton'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { NOT_REGISTERED, TECHNICAL_FIELDS, formatValue } from '../../features/assets/labels'
import type { AssetDetail } from '../../features/assets/types'
import { useResource } from '../../features/assets/useResource'
import { AttributeSheet } from '../../features/attributes/AttributeSheet'
import { DocumentLibrary } from '../../features/documents/DocumentLibrary'
import { testsApi } from '../../features/tests/api'
import { TestHistory } from '../../features/tests/TestHistory'
import type { TestCategory } from '../../features/tests/types'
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
          description="Datos de placa, información técnica en tablas y biblioteca de documentos originales con visor."
          icon={<DocumentIcon />}
        />
        <OptionCard
          to={`/motores/${asset.id}/pruebas`}
          title="Consultar pruebas realizadas"
          description="Historial de pruebas eléctricas, de vibraciones y termográficas, con informes y mediciones."
          icon={<CheckIcon />}
        />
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

function NameplateTable({ asset }: { asset: AssetDetail }) {
  const rows: [string, string | number | null, string?][] = [
    ['Fabricante', asset.manufacturer],
    ['Modelo', asset.model],
    ['Número de serie', asset.serial_number],
    ['Año de fabricación', asset.manufacturing_year],
    ...TECHNICAL_FIELDS.map(
      (field) =>
        [
          field.label,
          asset[field.key as keyof AssetDetail] as string | number | null,
          field.unit,
        ] as [string, string | number | null, string],
    ),
  ]
  return (
    <table className={styles.plateTable}>
      <caption>
        Datos base del registro del motor. Su verificación contra la placa física sigue el estado de
        verificación de la ficha.
      </caption>
      <tbody>
        {rows.map(([label, value, unit]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>
              {value === null || value === '' ? (
                <span className={styles.missing}>{NOT_REGISTERED}</span>
              ) : (
                formatValue(value, unit === '0–1' ? undefined : unit)
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function MotorDocumentation({ asset, refresh }: { asset: AssetDetail; refresh: () => void }) {
  useDocumentTitle(`Documentación · ${asset.name}`)
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Documentación técnica"
        title={asset.name}
        description="Documentos originales del motor e información técnica organizada en tablas. Cada dato técnico indica el documento del que proviene."
        breadcrumbs={motorCrumbs(asset, [{ label: 'Documentación' }])}
        actions={
          asset.status !== 'retired' ? (
            <LinkButton to={`/inventario/${asset.id}/editar`} variant="secondary">
              Editar datos de placa
            </LinkButton>
          ) : undefined
        }
      />
      <Panel
        title="Datos de placa"
        description="Fabricante, modelo y características nominales registradas para este motor."
      >
        <NameplateTable asset={asset} />
      </Panel>
      <DocumentLibrary asset={asset} onChanged={refresh} />
      <AttributeSheet asset={asset} onChanged={refresh} />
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
    return Object.fromEntries(totals) as Record<TestCategory, number>
  }, assetId)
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
            meta={countLabel(counts.data?.[item.category])}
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
      {counts.data?.other ? (
        <div className={styles.secondaryLinks}>
          <Link to={`/motores/${asset.id}/pruebas/otras`}>Otras pruebas ({counts.data.other})</Link>
        </div>
      ) : null}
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
  if (!route) return <NotFoundPage />
  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow={route.title}
        title={asset.name}
        description="Registros históricos de esta categoría, del más reciente al más antiguo. Abra uno para ver sus informes, mediciones y estado de revisión."
        breadcrumbs={motorCrumbs(asset, [
          { label: 'Pruebas realizadas', to: `/motores/${asset.id}/pruebas` },
          { label: route.title },
        ])}
      />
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
