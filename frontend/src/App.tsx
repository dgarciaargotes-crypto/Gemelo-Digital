import { Route, Routes } from 'react-router-dom'

import { AppShell } from './layouts/AppShell'
import { DocumentationPage } from './pages/DocumentationPage'
import { HomePage } from './pages/HomePage'
import { AssetDetailPage } from './pages/inventory/AssetDetailPage'
import { AssetCreatePage, AssetEditPage } from './pages/inventory/AssetFormPage'
import { DocumentViewerPage } from './pages/inventory/DocumentViewerPage'
import { ImportPage } from './pages/inventory/ImportPage'
import { InventoryPage } from './pages/inventory/InventoryPage'
import { ReplacementPage } from './pages/inventory/ReplacementPage'
import { TestExecutionPage } from './pages/inventory/TestExecutionPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/SettingsPage'
import { TestCatalogPage } from './pages/TestCatalogPage'
import { UnitPage } from './pages/UnitPage'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="unidades/:unitCode" element={<UnitPage />} />
        <Route path="inventario" element={<InventoryPage />} />
        <Route path="inventario/nuevo" element={<AssetCreatePage />} />
        <Route path="inventario/importar" element={<ImportPage />} />
        <Route path="inventario/:assetId" element={<AssetDetailPage />} />
        <Route path="inventario/:assetId/editar" element={<AssetEditPage />} />
        <Route path="inventario/:assetId/reemplazo" element={<ReplacementPage />} />
        <Route path="inventario/:assetId/documentos/:documentId" element={<DocumentViewerPage />} />
        <Route path="inventario/:assetId/pruebas/:executionId" element={<TestExecutionPage />} />
        <Route path="documentacion" element={<DocumentationPage />} />
        <Route path="configuracion" element={<SettingsPage />} />
        <Route path="configuracion/pruebas" element={<TestCatalogPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
