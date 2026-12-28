import { request } from '../assets/api'
import type { VerificationStatus } from '../assets/types'
import type {
  AssetAttribute,
  AttributeDefinition,
  AttributeDefinitionInput,
  AttributeHistoryEntry,
  AttributeReviewStatus,
  AttributeValue,
  AttributeWrite,
} from './types'

const DEFINITIONS = '/api/v1/attribute-definitions'

function attributeUrl(assetId: string, key: string): string {
  return `/api/v1/assets/${encodeURIComponent(assetId)}/attributes/${encodeURIComponent(key)}`
}

export const attributesApi = {
  definitions: (signal?: AbortSignal) =>
    request<AttributeDefinition[]>(`${DEFINITIONS}?include_inactive=true`, {}, signal),
  createDefinition: (payload: AttributeDefinitionInput) =>
    request<AttributeDefinition>(DEFINITIONS, { method: 'POST', body: JSON.stringify(payload) }),
  setDefinitionActive: (id: string, isActive: boolean) =>
    request<AttributeDefinition>(`${DEFINITIONS}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: isActive }),
    }),
  list: (assetId: string, signal?: AbortSignal) =>
    request<{ items: AssetAttribute[] }>(
      `/api/v1/assets/${encodeURIComponent(assetId)}/attributes`,
      {},
      signal,
    ),
  record: (assetId: string, key: string, payload: AttributeWrite) =>
    request<AttributeValue>(attributeUrl(assetId, key), {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  review: (
    assetId: string,
    key: string,
    status: AttributeReviewStatus,
    version: number,
    reason: string | null,
  ) =>
    request<AttributeValue>(`${attributeUrl(assetId, key)}/review`, {
      method: 'POST',
      body: JSON.stringify({ status, version, reason }),
    }),
  history: (assetId: string, key: string, signal?: AbortSignal) =>
    request<{ items: AttributeHistoryEntry[] }>(
      `${attributeUrl(assetId, key)}/history`,
      {},
      signal,
    ),
  setAssetVerification: (
    assetId: string,
    status: VerificationStatus,
    version: number,
    note: string | null,
  ) =>
    request<{ verification_status: VerificationStatus; row_version: number }>(
      `/api/v1/assets/${encodeURIComponent(assetId)}/verification`,
      { method: 'POST', body: JSON.stringify({ status, version, note }) },
    ),
}
