import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { emptyFormValues, toWritable, validate } from '../../src/features/assets/formModel'
import { UNITS, makeAsset, mockApi, renderApp } from './test-utils'

const SEEDED = makeAsset({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Motor ventilador de aire primario A – U1',
  import_key: 'U1-SEED-001',
})
const COMPLETE = makeAsset({
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Motor sintético B',
  unit: UNITS[1],
  plant_tag: 'TAG-SINT-01',
  manufacturer: 'Fabricante sintético',
  status: 'in_service',
})

describe('Inventario de motores', () => {
  it('calcula los indicadores a partir de los registros y marca los datos no registrados', async () => {
    mockApi({ assets: [SEEDED, COMPLETE] })
    renderApp('/inventario')

    const indicators = await screen.findByRole('region', { name: 'Indicadores del inventario' })
    expect(within(indicators).getByText('Total de motores').nextSibling).toHaveTextContent('2')

    const table = await screen.findByRole('table')
    const seededRow = within(table).getByRole('link', { name: SEEDED.name }).closest('tr')!
    // La clave temporal se muestra como clave de importación, nunca como tag oficial.
    expect(within(seededRow).getByText('Clave de importación: U1-SEED-001')).toBeInTheDocument()
    expect(within(seededRow).getAllByText('No registrado').length).toBeGreaterThanOrEqual(5)

    const completeRow = within(table).getByRole('link', { name: COMPLETE.name }).closest('tr')!
    expect(within(completeRow).getByText('TAG-SINT-01')).toBeInTheDocument()
    expect(within(completeRow).getByText('En servicio')).toBeInTheDocument()
  })

  it('filtra por unidad con las pestañas', async () => {
    mockApi({ assets: [SEEDED, COMPLETE] })
    const user = userEvent.setup()
    renderApp('/inventario')

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: /^Unidad 2/ }))
    expect(await screen.findByText(/Mostrando 1–1 de 1 motor/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: SEEDED.name })).not.toBeInTheDocument()
  })

  it('muestra la ficha distinguiendo ID interno, tag y clave de importación', async () => {
    mockApi({ assets: [SEEDED] })
    renderApp(`/inventario/${SEEDED.id}`)

    expect(await screen.findByRole('heading', { level: 1, name: SEEDED.name })).toBeInTheDocument()
    expect(screen.getByText(SEEDED.id)).toBeInTheDocument()
    expect(screen.getByText('Tag oficial de planta').nextSibling).toHaveTextContent('No registrado')
    expect(screen.getByText('U1-SEED-001')).toBeInTheDocument()
    expect(screen.getByText(/No es un tag oficial/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retirar motor' })).toBeInTheDocument()
  })
})

describe('Formulario de motor', () => {
  it('permite registrar un motor sin datos técnicos', () => {
    const values = { ...emptyFormValues('U1'), name: 'Motor nuevo' }
    expect(validate(values)).toEqual({})
    const payload = toWritable(values)
    expect(payload.rated_power_kw).toBeNull()
    expect(payload.plant_tag).toBeNull()
    expect(payload.status).toBeNull()
  })

  it('valida tipos, rangos y factor de potencia', () => {
    const errors = validate({
      ...emptyFormValues(''),
      name: 'M',
      manufacturing_year: '1800',
      rated_power_kw: '-5',
      rated_voltage_v: 'abc',
      power_factor: '1,5',
    })
    expect(errors.unit_code).toBeDefined()
    expect(errors.name).toBeDefined()
    expect(errors.manufacturing_year).toBeDefined()
    expect(errors.rated_power_kw).toMatch(/mayor que cero/)
    expect(errors.rated_voltage_v).toMatch(/número válido/)
    expect(errors.power_factor).toMatch(/superar/)
  })

  it('acepta decimales con coma', () => {
    const payload = toWritable({ ...emptyFormValues('U1'), name: 'Motor', power_factor: '0,89' })
    expect(payload.power_factor).toBe(0.89)
  })

  it('muestra errores de validación antes de enviar', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp('/inventario/nuevo')

    await user.click(await screen.findByRole('button', { name: 'Registrar motor' }))
    expect(
      await screen.findByText('Revise los campos marcados antes de guardar.'),
    ).toBeInTheDocument()
    expect(screen.getByText('El nombre debe tener al menos 2 caracteres.')).toBeInTheDocument()
  })
})
