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
import { AttributeCatalogPage } from './pages/AttributeCatalogPage'
import {
  MotorAllTestsPage,
  MotorEvaluationsPage,
  MotorTimelinePage,
} from './pages/motor/MotorHistoryPages'
import {
  MotorDocumentationPage,
  MotorHubPage,
  MotorTestCategoryPage,
  MotorTestsPage,
} from './pages/motor/MotorPages'
import { MotorModelPage } from './pages/motor/MotorModelPage'
import { NormativeCatalogPage } from './pages/NormativeCatalogPage'
import { NormativesPage } from './pages/NormativesPage'
import { SettingsPage } from './pages/SettingsPage'
import { TestCatalogPage } from './pages/TestCatalogPage'
import {
  TransformerDocumentationPage,
  TransformerPage,
  TransformersPage,
} from './pages/transformer/TransformerPages'
import { MotorsPage } from './pages/MotorsPage'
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
        <Route path="motores" element={<MotorsPage />} />
        <Route path="motores/:assetId" element={<MotorHubPage />} />
        <Route path="motores/:assetId/documentacion" element={<MotorDocumentationPage />} />
        <Route path="motores/:assetId/modelo-3d" element={<MotorModelPage />} />
        <Route path="motores/:assetId/documentacion/:documentId" element={<DocumentViewerPage />} />
        <Route path="motores/:assetId/pruebas" element={<MotorTestsPage />} />
        <Route path="motores/:assetId/pruebas/todas" element={<MotorAllTestsPage />} />
        <Route path="motores/:assetId/pruebas/evaluaciones" element={<MotorEvaluationsPage />} />
        <Route path="motores/:assetId/pruebas/historial" element={<MotorTimelinePage />} />
        <Route path="motores/:assetId/pruebas/:categoria" element={<MotorTestCategoryPage />} />
        <Route path="transformadores" element={<TransformersPage />} />
        <Route path="transformadores/:transformerId" element={<TransformerPage />} />
        <Route
          path="transformadores/:transformerId/documentacion"
          element={<TransformerDocumentationPage />}
        />
        <Route
          path="transformadores/:transformerId/documentacion/:documentId"
          element={<DocumentViewerPage />}
        />
        <Route path="documentacion" element={<DocumentationPage />} />
        <Route path="normativas" element={<NormativesPage />} />
        <Route path="configuracion" element={<SettingsPage />} />
        <Route path="configuracion/pruebas" element={<TestCatalogPage />} />
        <Route path="configuracion/atributos" element={<AttributeCatalogPage />} />
        <Route path="configuracion/normas" element={<NormativeCatalogPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
