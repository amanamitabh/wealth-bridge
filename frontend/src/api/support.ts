import { apiFetch } from './client'

// Shapes mirror backend/src/Modules/Support/Api/SupportEndpoints.cs.

export type TicketStatus = 'Open' | 'AwaitingAgent' | 'AwaitingCustomer' | 'Resolved'
export type AuthorRole = 'Customer' | 'Agent'

export const SUBJECT_MIN = 3
export const SUBJECT_MAX = 200
export const MESSAGE_MAX = 4000
export const ESCALATION_REASON_MAX = 500

export type CustomerMessage = {
  id: string
  authorRole: AuthorRole
  body: string
  createdAtUtc: string
}

export type CustomerTicketSummary = {
  id: string
  subject: string
  status: TicketStatus
  applicationId: string | null
  createdAtUtc: string
  lastMessageAtUtc: string
  messageCount: number
}

export type CustomerTicket = Omit<CustomerTicketSummary, 'messageCount'> & {
  messages: CustomerMessage[]
}

export type AgentQueueItem = {
  id: string
  customerUserId: string
  subject: string
  status: TicketStatus
  isEscalated: boolean
  applicationId: string | null
  createdAtUtc: string
  lastMessageAtUtc: string
  messageCount: number
  lastMessageRole: AuthorRole | null
}

export type AgentMessage = CustomerMessage & { authorUserId: string }

export type AgentTicket = {
  id: string
  customerUserId: string
  customerEmail: string | null
  subject: string
  status: TicketStatus
  isEscalated: boolean
  escalationReason: string | null
  escalatedAtUtc: string | null
  resolvedAtUtc: string | null
  createdAtUtc: string
  lastMessageAtUtc: string
  application: { id: string; status: string } | null
  messages: AgentMessage[]
}

export type SentimentLabel = 'Positive' | 'Neutral' | 'Negative'
export type NextBestAction = 'REQUEST_DOCUMENT' | 'ESCALATE_TO_REVIEWER' | 'SCHEDULE_CALLBACK' | 'NO_ACTION'

export type AssistResult = {
  ticketId: string
  analyzedMessageCount: number
  summary: string
  suggestedReply: string
  sentiment: {
    overall: SentimentLabel
    score: number
    trend: 'Improving' | 'Stable' | 'Worsening'
    escalate: boolean
    messages: Array<{ messageId: string; label: SentimentLabel; score: number }>
  }
  nextBestActions: Array<{ action: NextBestAction; reason: string }>
  metadata: { provider: string; fallback: boolean; redactionCount: number; durationMs: number }
}

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

export const customerSupportApi = {
  tickets: () => apiFetch<CustomerTicketSummary[]>('/api/support/tickets'),
  ticket: (id: string) => apiFetch<CustomerTicket>(`/api/support/tickets/${id}`),
  create: (subject: string, message: string, applicationId: string | null) =>
    apiFetch<CustomerTicket>('/api/support/tickets', post({ subject, message, applicationId })),
  reply: (id: string, body: string) => apiFetch<unknown>(`/api/support/tickets/${id}/messages`, post({ body })),
}

export type QueueFilter = { status: TicketStatus | 'Unresolved' | 'All'; escalatedOnly: boolean }

export const agentSupportApi = {
  queue: ({ status, escalatedOnly }: QueueFilter) => {
    const params = new URLSearchParams()
    if (status !== 'Unresolved') params.set('status', status)
    if (escalatedOnly) params.set('escalated', 'true')
    const query = params.toString()
    return apiFetch<AgentQueueItem[]>(`/api/agent/tickets${query ? `?${query}` : ''}`)
  },
  ticket: (id: string) => apiFetch<AgentTicket>(`/api/agent/tickets/${id}`),
  reply: (id: string, body: string) => apiFetch<unknown>(`/api/agent/tickets/${id}/messages`, post({ body })),
  escalate: (id: string, reason: string | null) => apiFetch<unknown>(`/api/agent/tickets/${id}/escalate`, post({ reason })),
  resolve: (id: string) => apiFetch<unknown>(`/api/agent/tickets/${id}/resolve`, post()),
  /** Runs the AI assistant. Audited and rate-limited server-side, so only call it on an explicit click. */
  assist: (id: string) => apiFetch<AssistResult>(`/api/agent/tickets/${id}/assist`, post()),
}

export const ticketStatusLabel = (status: TicketStatus, viewer: 'customer' | 'agent') => {
  switch (status) {
    case 'Open': return viewer === 'customer' ? 'Waiting for support' : 'New'
    case 'AwaitingAgent': return viewer === 'customer' ? 'Waiting for support' : 'Customer replied'
    case 'AwaitingCustomer': return viewer === 'customer' ? 'Awaiting your reply' : 'Waiting on customer'
    case 'Resolved': return 'Resolved'
  }
}

export const ticketStatusColor = (status: TicketStatus, viewer: 'customer' | 'agent') => {
  if (status === 'Resolved') return 'success' as const
  if (viewer === 'customer') return status === 'AwaitingCustomer' ? 'warning' as const : 'default' as const
  return status === 'AwaitingCustomer' ? 'default' as const : 'warning' as const
}
