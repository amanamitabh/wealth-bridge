// Shared enum helpers. The API serializes enums as strings, but older responses
// may still carry numeric values, so both forms are normalized here.

export type EnumValue = string | number

export const applicationStatuses = ['Draft', 'Submitted', 'KycPending', 'UnderReview', 'InfoRequired', 'Approved', 'Rejected'] as const
export const documentStatuses = ['Pending', 'Quarantined', 'ScanPassed', 'Verified', 'Rejected'] as const

export type ApplicationStatus = (typeof applicationStatuses)[number]
export type DocumentStatus = (typeof documentStatuses)[number]

export function normalizeEnum<T extends string>(value: EnumValue, names: readonly T[]): T | string {
  if (typeof value === 'number') return names[value] ?? 'Unknown'
  const numeric = Number(value)
  if (value !== '' && Number.isInteger(numeric) && numeric >= 0 && numeric < names.length) return names[numeric]
  return value
}

export const applicationStatus = (value: EnumValue) => normalizeEnum(value, applicationStatuses)
export const documentStatus = (value: EnumValue) => normalizeEnum(value, documentStatuses)

/** "UnderReview" -> "Under Review" */
export const humanize = (value: string) => value.replace(/([A-Z])/g, ' $1').trim()

type ChipColor = 'default' | 'success' | 'error' | 'warning' | 'info'

export function applicationStatusColor(value: EnumValue): ChipColor {
  const status = applicationStatus(value)
  if (status === 'Approved') return 'success'
  if (status === 'Rejected') return 'error'
  if (status === 'UnderReview' || status === 'KycPending') return 'warning'
  if (status === 'InfoRequired') return 'info'
  return 'default'
}

export function documentStatusColor(value: EnumValue): ChipColor {
  const status = documentStatus(value)
  if (status === 'Verified') return 'success'
  if (status === 'Rejected') return 'error'
  if (status === 'ScanPassed' || status === 'Quarantined') return 'warning'
  return 'default'
}

export const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
