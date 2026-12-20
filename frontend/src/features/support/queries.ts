import { useQuery } from '@tanstack/react-query'
import { agentSupportApi, customerSupportApi, type QueueFilter } from '../../api/support'

export const supportKeys = {
  customerAll: ['support', 'customer'] as const,
  customerTickets: ['support', 'customer', 'tickets'] as const,
  customerTicket: (id: string) => ['support', 'customer', 'tickets', id] as const,
  agentAll: ['support', 'agent'] as const,
  agentQueue: (filter: QueueFilter) => ['support', 'agent', 'queue', filter] as const,
  agentTicket: (id: string) => ['support', 'agent', 'tickets', id] as const,
}

export const useCustomerTickets = () =>
  useQuery({ queryKey: supportKeys.customerTickets, queryFn: customerSupportApi.tickets })

export const useCustomerTicket = (id: string | null) =>
  useQuery({ queryKey: supportKeys.customerTicket(id ?? ''), queryFn: () => customerSupportApi.ticket(id!), enabled: !!id, retry: false })

export const useAgentQueue = (filter: QueueFilter) =>
  useQuery({ queryKey: supportKeys.agentQueue(filter), queryFn: () => agentSupportApi.queue(filter) })

// Each fetch writes a "ticket viewed" audit entry, so avoid background refetching on window focus.
export const useAgentTicket = (id: string) =>
  useQuery({ queryKey: supportKeys.agentTicket(id), queryFn: () => agentSupportApi.ticket(id), retry: false, refetchOnWindowFocus: false })
