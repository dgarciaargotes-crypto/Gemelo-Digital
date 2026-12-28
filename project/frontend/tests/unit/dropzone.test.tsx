import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DropZone } from '../../src/components/ui/DropZone'
import { suggestCategory } from '../../src/features/documents/labels'

function dataTransfer(files: File[]) {
  return { files, types: ['Files'], dropEffect: 'none' }
}

describe('Arrastrar y soltar', () => {
  it('entrega los archivos soltados y ofrece el explorador del sistema', () => {
    const onFiles = vi.fn()
    render(<DropZone onFiles={onFiles} hint="Hasta 200 MB." />)
    const zone = screen.getByTestId('dropzone')
    const files = [
      new File(['%PDF-1.4'], 'informe.pdf', { type: 'application/pdf' }),
      new File(['x'], 'foto.jpg', { type: 'image/jpeg' }),
    ]

    fireEvent.dragEnter(zone, { dataTransfer: dataTransfer(files) })
    expect(screen.getByText('Suelte para adjuntar')).toBeInTheDocument()
    fireEvent.drop(zone, { dataTransfer: dataTransfer(files) })

    expect(onFiles).toHaveBeenCalledWith(files)
    expect(screen.getByRole('button', { name: 'Seleccionar desde el equipo' })).toBeEnabled()
  })

  it('respeta una zona deshabilitada y la carga de un solo archivo', () => {
    const onFiles = vi.fn()
    const { rerender } = render(<DropZone onFiles={onFiles} disabled />)
    const files = [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')]
    fireEvent.drop(screen.getByTestId('dropzone'), { dataTransfer: dataTransfer(files) })
    expect(onFiles).not.toHaveBeenCalled()

    rerender(<DropZone onFiles={onFiles} multiple={false} />)
    fireEvent.drop(screen.getByTestId('dropzone'), { dataTransfer: dataTransfer(files) })
    expect(onFiles).toHaveBeenCalledWith([files[0]])
  })

  it('sugiere la categoría documental por nombre y extensión', () => {
    expect(suggestCategory('placa-motor.pdf')).toBe('nameplate')
    expect(suggestCategory('Datasheet ABB.pdf')).toBe('datasheet')
    expect(suggestCategory('manual de operación.pdf')).toBe('manual')
    expect(suggestCategory('espectro.csv')).toBe('test_data')
    expect(suggestCategory('IMG_0001.JPG')).toBe('photo')
    expect(suggestCategory('informe.pdf')).toBe('technical_report')
  })
})
