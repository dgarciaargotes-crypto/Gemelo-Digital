import { useSyncExternalStore } from 'react'

/**
 * Rótulos «Anexo 1.1 ·», «2.4.1 ·» del informe de la contratista. Ocultos por defecto (pedido del
 * usuario del 2026-12-27); se vuelven a mostrar desde Configuración. Se guarda en este navegador.
 */
const KEY = 'gemelo.informeElectrico.rotulosAnexo'
const EVENT = 'gemelo:rotulos-anexo'

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function setAnnexLabels(show: boolean) {
  try {
    window.localStorage.setItem(KEY, show ? '1' : '0')
  } catch {
    // Sin almacenamiento local: la preferencia dura hasta recargar.
  }
  window.dispatchEvent(new Event(EVENT))
}

export function useAnnexLabels(): boolean {
  return useSyncExternalStore(subscribe, read, () => false)
}

/** Quita «Anexo 2.1.1 · » o «2.4.1 · » del inicio de un título cuando los rótulos están ocultos. */
export function annexTitle(title: string, show: boolean): string {
  if (show) return title
  return title.replace(/^(Anexo\s+)?\d+(\.\d+)*\s*·\s*/, '').replace(/\s*\(Anexo \d+\)$/, '')
}
