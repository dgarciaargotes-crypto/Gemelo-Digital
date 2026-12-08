import { createContext, useContext } from 'react'

import type { ReportData } from './types'

export type Path = (string | number)[]

interface EditState {
  data: ReportData
  editing: boolean
  set: (path: Path, value: unknown) => void
}

export const EditContext = createContext<EditState>({ data: {}, editing: false, set: () => {} })

export function useEdit() {
  return useContext(EditContext)
}

export function getIn(obj: unknown, path: Path): unknown {
  let cur: unknown = obj
  for (const key of path) {
    if (cur === null || cur === undefined) return undefined
    cur = (cur as Record<string | number, unknown>)[key]
  }
  return cur
}

export function setIn<T>(obj: T, path: Path, value: unknown): T {
  if (path.length === 0) return value as T
  const [head, ...rest] = path
  const base: Record<string | number, unknown> = Array.isArray(obj)
    ? ([...obj] as unknown as Record<string | number, unknown>)
    : { ...((obj as Record<string, unknown>) ?? {}) }
  base[head] = setIn(base[head], rest, value)
  return base as T
}

export function parseInput(text: string): number | null {
  const raw = text.trim().replace(/\s/g, '')
  if (!raw) return null
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}
