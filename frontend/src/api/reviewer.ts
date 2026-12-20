import { apiFetch } from './client'
import type { EnumValue } from './status'

// Shapes mirror the reviewer endpoints in
// backend/src/Modules/Applications/Api/ApplicationsEndpoints.cs and
// backend/src/Modules/Kyc/Api/KycEndpoints.cs.

export type Product = {
  id: string
  name: string
  code: string
  description: string
  minimumIncome: number
}

export type ReviewQueueItem = {
  id: string
  customerUserId: string
  productId: string
  status: EnumValue
  createdAtUtc: string
  updatedAtUtc: string
}

export type TimelineEntry = {
  status: EnumValue
  reason: string | null
  createdAtUtc: string
}

export type ReviewApplicationDetail = ReviewQueueItem & {
  /** Raw JSON string stored in applications.FormDataJson. */
  formDataJson: string
  timeline: TimelineEntry[]
}

export type ReviewDecision = 'Approved' | 'Rejected' | 'InfoRequired'

export type KycQueueItem = {
  id: string
  applicationId: string
  customerUserId: string
  documentType: string
  fileName: string
  status: EnumValue
  createdAtUtc: string
  updatedAtUtc: string
}

export type KycDocumentDetail = {
  id: string
  applicationId: string
  customerUserId: string
  documentType: string
  fileName: string
  contentType: string
  sizeBytes: number
  status: EnumValue
  rejectionReason: string | null
  /** Short-lived (5 min) presigned URL. Fetching the detail writes a document-view audit entry. */
  downloadUrl: string
}

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const reviewerApi = {
  products: () => apiFetch<Product[]>('/api/products'),

  applicationQueue: () => apiFetch<ReviewQueueItem[]>('/api/reviewer/applications'),
  application: (id: string) => apiFetch<ReviewApplicationDetail>(`/api/reviewer/applications/${id}`),
  startReview: (id: string) =>
    apiFetch<{ id: string; status: EnumValue }>(`/api/reviewer/applications/${id}/under-review`, { method: 'POST' }),
  decide: (id: string, decision: ReviewDecision, reason: string | null) =>
    apiFetch<{ id: string; status: EnumValue }>(`/api/reviewer/applications/${id}/decision`, json({ decision, reason })),

  documentQueue: () => apiFetch<KycQueueItem[]>('/api/reviewer/kyc/documents'),
  document: (id: string) => apiFetch<KycDocumentDetail>(`/api/reviewer/kyc/documents/${id}`),
  verifyDocument: (id: string) =>
    apiFetch<{ id: string; status: EnumValue }>(`/api/reviewer/kyc/documents/${id}/verify`, { method: 'POST' }),
  rejectDocument: (id: string, reason: string) =>
    apiFetch<{ id: string; status: EnumValue; rejectionReason: string }>(`/api/reviewer/kyc/documents/${id}/reject`, json({ reason })),
}
