import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { SearchIcon } from '../../components/icons/Icons'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { LinkButton } from '../../components/ui/LinkButton'
import { StatusPill } from '../../components/ui/StatusPill'
import { cx } from '../../utils/cx'
import { assetsApi } from './api'
import {
  NOT_REGISTERED,
  STATUS_OPTIONS,
  VERIFICATION_LABELS,
  formatShortDate,
  statusLabel,
  statusTone,
} from './labels'
import type { AssetListQuery } from './types'
import { useResource } from './useResource'
import styles from './AssetInventory.module.css'
import { LoadingState } from '../../components/ui/LoadingState'

interface Column {
  key: string
  label: string
  sortable?: boolean
  className?: string
}

const COLUMNS: Column[] = [
  { key: 'id', label: 'ID interno', sortable: true },
  { key: 'name', label: 'Nombre del motor', sortable: true, className: 'nameCol' },
  { key: 'unit', label: 'Unidad', sortable: true },
  { key: 'plant_tag', label: 'Tag de planta', sortable: true },
  { key: 'manufacturer', label: 'Fabricante', sortable: true },
  { key: 'model', label: 'Modelo', sortable: true },
  { key: 'serial_number', label: 'N.º de serie', sortable: true },
  { key: 'location', label: 'Ubicación', sortable: true },
  { key: 'status', label: 'Estado', sortable: true },
  { key: 'updated_at', label: 'Última actualización', sortable: true },
  { key: 'actions', label: 'Acciones' },
]

const FILTER_KEYS = [
  'q',
  'unit',
  'status',
  'verification_status',
  'manufacturer',
  'location',
  'has_plant_tag',
] as const

const PAGE_SIZES = [10, 20, 50, 100]

interface AssetInventoryProps {
  /** Si se indica, la tabla queda restringida a esa unidad (vista por unidad). */
  fixedUnit?: string
  units?: { code: string; name: string; count: number }[]
  /** Cambia cuando otro componente modifica el inventario y la tabla debe recargarse. */
  refreshKey?: number
}

function Cell({ value, mono }: { value: string | null; mono?: boolean }) {
  if (!value) return <span className={styles.missing}>{NOT_REGISTERED}</span>
  return <span className={mono ? styles.mono : undefined}>{value}</span>
}

export function AssetInventory({ fixedUnit, units = [], refreshKey = 0 }: AssetInventoryProps) {
  const [params, setParams] = useSearchParams()
  const [searchDraft, setSearchDraft] = useState(params.get('q') ?? '')
  const [showFilters, setShowFilters] = useState(false)

  const page = Math.max(1, Number(params.get('page')) || 1)
  const pageSize = PAGE_SIZES.includes(Number(params.get('page_size')))
    ? Number(params.get('page_size'))
    : 20
  const sortBy = params.get('sort_by') ?? 'name'
  const sortDir = params.get('sort_dir') === 'desc' ? 'desc' : 'asc'

  const query: AssetListQuery = {
    q: params.get('q') ?? undefined,
    unit: fixedUnit ?? params.get('unit') ?? undefined,
    status: params.get('status') ?? undefined,
    verification_status: params.get('verification_status') ?? undefined,
    manufacturer: params.get('manufacturer') ?? undefined,
    location: params.get('location') ?? undefined,
    has_plant_tag: params.get('has_plant_tag') ?? undefined,
    page,
    page_size: pageSize,
    sort_by: sortBy,
    sort_dir: sortDir,
  }
  const queryKey = `${JSON.stringify(query)}|${refreshKey}`
  const { data, loading, error, reload } = useResource(
    (signal) => assetsApi.list(query, signal),
    queryKey,
  )

  // Mantiene el cuadro de búsqueda sincronizado si la URL cambia desde fuera (buscador global).
  const urlQuery = params.get('q') ?? ''
  useEffect(() => {
    setSearchDraft(urlQuery)
  }, [urlQuery])

  function update(changes: Record<string, string | null>, resetPage = true) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
        }
        if (resetPage) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  // Búsqueda con espera breve para no consultar en cada tecla.
  useEffect(() => {
    if (searchDraft === urlQuery) return
    // Sin recortar espacios: el backend normaliza y así no se pierde lo que el usuario escribe.
    const handle = window.setTimeout(() => update({ q: searchDraft || null }), 300)
    return () => window.clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft])

  const activeFilters = FILTER_KEYS.filter(
    (key) => key !== 'q' && !(fixedUnit && key === 'unit') && params.get(key),
  ).length

  function toggleSort(key: string) {
    if (sortBy === key) update({ sort_dir: sortDir === 'asc' ? 'desc' : 'asc' }, false)
    else update({ sort_by: key, sort_dir: 'asc' }, false)
  }

  function clearAll() {
    setSearchDraft('')
    update(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])))
  }

  const total = data?.total ?? 0
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1
  const lastItem = Math.min(total, page * pageSize)
  const hasCriteria = Boolean(params.get('q')) || activeFilters > 0

  return (
    <div className={styles.inventory}>
      <div className={styles.toolbar} role="search">
        <label className={styles.search}>
          <span className="visually-hidden">Buscar motores</span>
          <SearchIcon className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Buscar por nombre, tag, alias, fabricante, serie, ubicación o ID…"
          />
        </label>
        <Button
          variant="secondary"
          onClick={() => setShowFilters((value) => !value)}
          aria-expanded={showFilters}
          aria-controls="inventory-filters"
        >
          Filtros{activeFilters ? ` (${activeFilters})` : ''}
        </Button>
        {hasCriteria ? (
          <Button variant="ghost" onClick={clearAll}>
            Limpiar
          </Button>
        ) : null}
      </div>

      {!fixedUnit && units.length ? (
        <div className={styles.tabs} role="group" aria-label="Filtrar por unidad">
          {[
            { code: '', name: 'Todas', count: units.reduce((sum, unit) => sum + unit.count, 0) },
            ...units,
          ].map((unit) => {
            const active = (params.get('unit') ?? '') === unit.code
            return (
              <button
                key={unit.code || 'all'}
                type="button"
                className={cx(styles.tab, active ? styles.tabActive : undefined)}
                aria-pressed={active}
                onClick={() => update({ unit: unit.code || null })}
              >
                {unit.name}
                <span className={styles.tabCount}>{unit.count}</span>
              </button>
            )
          })}
        </div>
      ) : null}

      {showFilters ? (
        <div id="inventory-filters" className={styles.filters}>
          <label className={styles.filter}>
            <span>Estado del activo</span>
            <select
              value={params.get('status') ?? ''}
              onChange={(event) => update({ status: event.target.value })}
            >
              <option value="">Todos</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              <option value="retired">Retirado</option>
              <option value="unregistered">{NOT_REGISTERED}</option>
            </select>
          </label>
          <label className={styles.filter}>
            <span>Verificación</span>
            <select
              value={params.get('verification_status') ?? ''}
              onChange={(event) => update({ verification_status: event.target.value })}
            >
              <option value="">Todas</option>
              {Object.entries(VERIFICATION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filter}>
            <span>Tag oficial</span>
            <select
              value={params.get('has_plant_tag') ?? ''}
              onChange={(event) => update({ has_plant_tag: event.target.value })}
            >
              <option value="">Con o sin tag</option>
              <option value="true">Con tag registrado</option>
              <option value="false">Sin tag registrado</option>
            </select>
          </label>
          <label className={styles.filter}>
            <span>Fabricante contiene</span>
            <input
              type="text"
              defaultValue={params.get('manufacturer') ?? ''}
              onBlur={(event) => update({ manufacturer: event.target.value.trim() })}
              onKeyDown={(event) => {
                if (event.key === 'Enter')
                  update({ manufacturer: event.currentTarget.value.trim() })
              }}
            />
          </label>
          <label className={styles.filter}>
            <span>Ubicación contiene</span>
            <input
              type="text"
              defaultValue={params.get('location') ?? ''}
              onBlur={(event) => update({ location: event.target.value.trim() })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') update({ location: event.currentTarget.value.trim() })
              }}
            />
          </label>
        </div>
      ) : null}

      {error ? (
        <Alert
          tone="error"
          title="No fue posible consultar el inventario"
          action={
            <Button variant="secondary" onClick={reload}>
              Reintentar
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}

      {data && data.total === 0 && !loading ? (
        hasCriteria ? (
          <EmptyState
            badge="Sin resultados"
            title="Ningún motor coincide con la búsqueda"
            description="Revise el texto buscado o limpie los filtros aplicados."
            titleAs="h3"
            action={
              <Button variant="secondary" onClick={clearAll}>
                Limpiar búsqueda y filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            badge="Sin registros"
            title={
              fixedUnit
                ? `No hay motores registrados en ${fixedUnit}`
                : 'No hay motores registrados'
            }
            description="No se muestran motores de ejemplo. Registre un motor o importe un inventario validado."
            titleAs="h3"
            action={
              <>
                <LinkButton to="/inventario/nuevo">Agregar motor</LinkButton>
                <LinkButton to="/inventario/importar" variant="secondary">
                  Importar motores
                </LinkButton>
              </>
            }
          />
        )
      ) : null}

      {data && data.total > 0 ? (
        <>
          <p className={styles.resultInfo} role="status" aria-live="polite">
            {loading ? 'Actualizando… ' : ''}
            Mostrando {firstItem}–{lastItem} de {total} {total === 1 ? 'motor' : 'motores'}
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table} aria-busy={loading}>
              <thead>
                <tr>
                  {COLUMNS.filter((column) => !(fixedUnit && column.key === 'unit')).map(
                    (column) => {
                      const sorted = sortBy === column.key
                      return (
                        <th
                          key={column.key}
                          scope="col"
                          aria-sort={
                            sorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined
                          }
                        >
                          {column.sortable ? (
                            <button
                              type="button"
                              className={styles.sortButton}
                              onClick={() => toggleSort(column.key)}
                            >
                              {column.label}
                              <span className={styles.sortMark} aria-hidden="true">
                                {sorted ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                              </span>
                            </button>
                          ) : (
                            column.label
                          )}
                        </th>
                      )
                    },
                  )}
                </tr>
              </thead>
              <tbody>
                {data.items.map((asset) => (
                  <tr
                    key={asset.id}
                    className={asset.status === 'retired' ? styles.retired : undefined}
                  >
                    <td>
                      <span className={styles.uuid} title={asset.id}>
                        {asset.id.slice(0, 8)}
                      </span>
                    </td>
                    <td className={styles.nameCell}>
                      <Link to={`/inventario/${asset.id}`} className={styles.nameLink}>
                        {asset.name}
                      </Link>
                      {asset.import_key ? (
                        <span
                          className={styles.importKey}
                          title="Clave temporal de importación; no es un tag oficial"
                        >
                          Clave de importación: {asset.import_key}
                        </span>
                      ) : null}
                    </td>
                    {fixedUnit ? null : (
                      <td>
                        <span className={styles.unitChip}>{asset.unit.code}</span>
                      </td>
                    )}
                    <td>
                      <Cell value={asset.plant_tag} mono />
                    </td>
                    <td>
                      <Cell value={asset.manufacturer} />
                    </td>
                    <td>
                      <Cell value={asset.model} />
                    </td>
                    <td>
                      <Cell value={asset.serial_number} mono />
                    </td>
                    <td>
                      <Cell value={asset.location} />
                    </td>
                    <td>
                      <StatusPill tone={statusTone(asset.status)}>
                        {statusLabel(asset.status)}
                      </StatusPill>
                    </td>
                    <td className={styles.date}>{formatShortDate(asset.updated_at)}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <Link to={`/inventario/${asset.id}`} aria-label={`Ver ${asset.name}`}>
                          Ver
                        </Link>
                        {asset.status !== 'retired' ? (
                          <Link
                            to={`/inventario/${asset.id}/editar`}
                            aria-label={`Editar ${asset.name}`}
                          >
                            Editar
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav className={styles.pagination} aria-label="Paginación del inventario">
            <label className={styles.pageSize}>
              <span>Filas por página</span>
              <select
                value={pageSize}
                onChange={(event) => update({ page_size: event.target.value })}
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.pageButtons}>
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => update({ page: String(page - 1) }, false)}
              >
                Anterior
              </Button>
              <span className={styles.pageInfo}>
                Página {page} de {Math.max(1, data.pages)}
              </span>
              <Button
                variant="secondary"
                disabled={page >= data.pages}
                onClick={() => update({ page: String(page + 1) }, false)}
              >
                Siguiente
              </Button>
            </div>
          </nav>
        </>
      ) : null}

      {!data && loading ? <LoadingState label="Cargando inventario…" /> : null}
    </div>
  )
}
