import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

const STORAGE_KEY = 'gemelo.theme'

async function getStoredTheme(page: Page): Promise<string | null> {
  return page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
}

test.describe('Temas', () => {
  test('alterna Automático, Claro y Oscuro desde la barra superior y persiste', async ({
    page,
  }) => {
    await page.goto('/configuracion')

    const toggle = page.getByRole('button', { name: /Tema:/ })
    await expect(toggle).toHaveAccessibleName('Tema: Automático. Cambiar a Claro.')
    await expect(page.locator('html')).not.toHaveAttribute('data-theme')
    await expect(page.getByText('Modo aplicado:')).toContainText('Claro (según el sistema)')

    await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(toggle).toHaveAccessibleName('Tema: Claro. Cambiar a Oscuro.')
    expect(await getStoredTheme(page)).toBe('light')
    await expect(page.getByRole('radio', { name: /^Claro/ })).toBeChecked()

    await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(toggle).toHaveAccessibleName('Tema: Oscuro. Cambiar a Automático.')
    expect(await getStoredTheme(page)).toBe('dark')
    await expect(page.getByRole('radio', { name: /^Oscuro/ })).toBeChecked()

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('radio', { name: /^Oscuro/ })).toBeChecked()

    await page.getByRole('button', { name: /Tema:/ }).click()
    await expect(page.locator('html')).not.toHaveAttribute('data-theme')
    expect(await getStoredTheme(page)).toBe('system')
    await expect(toggle).toHaveAccessibleName('Tema: Automático. Cambiar a Claro.')
  })

  test('respeta prefers-color-scheme cuando el modo es Automático', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/configuracion')

    await expect(page.locator('html')).not.toHaveAttribute('data-theme')
    await expect(page.getByText('Modo aplicado:')).toContainText('Oscuro (según el sistema)')
    expect(await getStoredTheme(page)).toBe('system')

    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.getByText('Modo aplicado:')).toContainText('Claro (según el sistema)')
  })

  test('aplica el tema guardado antes de interactuar con la página', async ({ page }) => {
    await page.addInitScript((key) => {
      window.localStorage.setItem(key, 'dark')
    }, STORAGE_KEY)

    await page.goto('/')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('button', { name: /Tema: Oscuro/ })).toBeVisible()
  })
})
