import { PriorityHighRounded, RefreshRounded } from '@mui/icons-material'
import {
  Alert, Box, Button, Card, Chip, CircularProgress, FormControlLabel, Switch, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { formatDateTime } from '../../api/status'
import { ticketStatusColor, ticketStatusLabel, type QueueFilter } from '../../api/support'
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
      title="Support queue"
      actions={<Button startIcon={<RefreshRounded />} onClick={() => queue.refetch()} disabled={queue.isFetching}>Refresh</Button>}
    >
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
        <ToggleButtonGroup exclusive size="small" value={filter.status} onChange={(_, status: QueueFilter['status'] | null) => status && setFilter((f) => ({ ...f, status }))} sx={{ flexWrap: 'wrap' }}>
          {STATUS_FILTERS.map((f) => <ToggleButton key={f.value} value={f.value} sx={{ textTransform: 'none', px: 2 }}>{f.label}</ToggleButton>)}
        </ToggleButtonGroup>
        <FormControlLabel
          control={<Switch checked={filter.escalatedOnly} onChange={(e) => setFilter((f) => ({ ...f, escalatedOnly: e.target.checked }))} />}
          label="Escalated only"
        />
      </Box>

      {queue.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(queue.error, 'Unable to load the support queue.')}</Alert>}

      <Card>
        {queue.isLoading ? (
          <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>No tickets in this view.</Typography>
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
                        <Typography sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{ticket.subject}</Typography>
                      </Box>
                    </TableCell>
                    <TableCell><Chip size="small" label={ticketStatusLabel(ticket.status, 'agent')} color={ticketStatusColor(ticket.status, 'agent')} /></TableCell>
                    <TableCell>
                      <Typography variant="body2">{formatDateTime(ticket.lastMessageAtUtc)}</Typography>
                      <Typography variant="body2" color="text.secondary">by {ticket.lastMessageRole === 'Agent' ? 'agent' : 'customer'}</Typography>
                    </TableCell>
                    <TableCell>{ticket.messageCount}</TableCell>
                    <TableCell>{formatDateTime(ticket.createdAtUtc)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </AgentLayout>
  )
}
