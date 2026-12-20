import { PriorityHighRounded } from '@mui/icons-material'
import {
  Alert, Box, Button, Chip, CircularProgress, FormControlLabel, Link, Switch, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Typography,
} from '@mui/material'
import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { formatDateTime } from '../../api/status'
import { ticketStatusColor, ticketStatusLabel, type QueueFilter } from '../../api/support'
import FilterTabs from '../../components/FilterTabs'
import AgentLayout from './AgentLayout'
import { useAgentQueue } from './queries'

const STATUS_FILTERS: Array<{ value: QueueFilter['status']; label: string }> = [
  { value: 'Unresolved', label: 'Unresolved' },
  { value: 'Open', label: 'New' },
  { value: 'AwaitingAgent', label: 'Customer replied' },
  { value: 'AwaitingCustomer', label: 'Waiting on customer' },
  { value: 'Resolved', label: 'Resolved' },
  { value: 'All', label: 'All' },
]

export default function AgentQueuePage() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<QueueFilter>({ status: 'Unresolved', escalatedOnly: false })
  const queue = useAgentQueue(filter)
  const rows = queue.data ?? []

  return (
    <AgentLayout
      title="Support tickets"
      subtitle="Questions from customers, newest activity first. Open one to read the thread and draft a reply."
      actions={<Button variant="outlined" onClick={() => queue.refetch()} disabled={queue.isFetching}>{queue.isFetching ? 'Refreshing…' : 'Refresh'}</Button>}
    >
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
        <FilterTabs label="Filter by ticket status" value={filter.status} onChange={(status) => setFilter((f) => ({ ...f, status }))} options={STATUS_FILTERS} />
        <FormControlLabel
          control={<Switch checked={filter.escalatedOnly} onChange={(e) => setFilter((f) => ({ ...f, escalatedOnly: e.target.checked }))} />}
          label="Only escalated"
        />
      </Box>

      {queue.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(queue.error, 'Unable to load the support queue.')}</Alert>}

      <Box>
        {queue.isLoading ? (
          <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ py: 4, color: 'text.secondary' }}>{filter.status === 'Unresolved' && !filter.escalatedOnly ? 'No open tickets. Everyone has an answer.' : 'Nothing here. Try another filter.'}</Typography>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Subject</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Last message</TableCell>
                  <TableCell>Messages</TableCell>
                  <TableCell>Opened</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((ticket) => (
                  <TableRow key={ticket.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/agent/tickets/${ticket.id}`)}>
                    <TableCell sx={{ maxWidth: 360 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {ticket.isEscalated && <Chip size="small" color="error" icon={<PriorityHighRounded />} label="Escalated" />}
                        <Link component={RouterLink} to={`/agent/tickets/${ticket.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600, wordBreak: 'break-word', textDecoration: 'none', color: 'text.primary', '&:hover': { textDecoration: 'underline' } }}>{ticket.subject}</Link>
                      </Box>
                    </TableCell>
                    <TableCell><Chip size="small" label={ticketStatusLabel(ticket.status, 'agent')} color={ticketStatusColor(ticket.status, 'agent')} /></TableCell>
                    <TableCell>
                      <Typography variant="body2">{formatDateTime(ticket.lastMessageAtUtc)}</Typography>
                      <Typography variant="body2" color="text.secondary">From {ticket.lastMessageRole === 'Agent' ? 'us' : 'the customer'}</Typography>
                    </TableCell>
                    <TableCell>{ticket.messageCount}</TableCell>
                    <TableCell>{formatDateTime(ticket.createdAtUtc)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>
    </AgentLayout>
  )
}
