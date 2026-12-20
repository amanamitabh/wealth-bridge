import { zodResolver } from '@hookform/resolvers/zod'
import { AddRounded, RefreshRounded, SendRounded } from '@mui/icons-material'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Container, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { apiFetch, errorMessage } from '../../api/client'
import { applicationStatus, formatDateTime, humanize, type EnumValue } from '../../api/status'
import { customerSupportApi, MESSAGE_MAX, SUBJECT_MAX, SUBJECT_MIN, ticketStatusColor, ticketStatusLabel } from '../../api/support'
import MessageThread from './MessageThread'
import { supportKeys, useCustomerTicket, useCustomerTickets } from './queries'

type ApplicationOption = { id: string; status: EnumValue }

const newTicketSchema = z.object({
  subject: z.string().trim().min(SUBJECT_MIN, `At least ${SUBJECT_MIN} characters.`).max(SUBJECT_MAX, `At most ${SUBJECT_MAX} characters.`),
  applicationId: z.string(),
  message: z.string().trim().min(1, 'Please describe your question.').max(MESSAGE_MAX, `At most ${MESSAGE_MAX} characters.`),
})
type NewTicket = z.infer<typeof newTicketSchema>

export default function CustomerSupportPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const tickets = useCustomerTickets()
  const selectedId = searchParams.get('ticket') ?? tickets.data?.[0]?.id ?? null
  const ticket = useCustomerTicket(selectedId)
  const [createOpen, setCreateOpen] = useState(false)
  const [reply, setReply] = useState('')

  const applications = useQuery({
    queryKey: ['support', 'customer', 'applications'],
    queryFn: () => apiFetch<ApplicationOption[]>('/api/applications'),
    enabled: createOpen,
  })

  const select = (id: string) => setSearchParams({ ticket: id })
  const refreshAll = () => queryClient.invalidateQueries({ queryKey: supportKeys.customerAll })

  const form = useForm<NewTicket>({ resolver: zodResolver(newTicketSchema), defaultValues: { subject: '', applicationId: '', message: '' } })

  const create = useMutation({
    mutationFn: (values: NewTicket) => customerSupportApi.create(values.subject, values.message, values.applicationId || null),
    onSuccess: async (created) => {
      setCreateOpen(false)
      form.reset()
      await refreshAll()
      select(created.id)
    },
  })

  const sendReply = useMutation({
    mutationFn: () => customerSupportApi.reply(selectedId!, reply.trim()),
    onSuccess: async () => {
      setReply('')
      await refreshAll()
    },
  })

  const replyTooLong = reply.trim().length > MESSAGE_MAX

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, mb: 4, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box>
          <Typography component="h1" variant="h3" sx={{ fontWeight: 800, mb: 0.5 }}>Support</Typography>
          <Typography sx={{ color: 'text.secondary' }}>Ask a question and our support team will get back to you.</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<RefreshRounded />} onClick={refreshAll}>Refresh</Button>
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => { create.reset(); setCreateOpen(true) }}>New ticket</Button>
        </Stack>
      </Box>

      {tickets.isError && <Alert severity="error" sx={{ mb: 3 }}>{errorMessage(tickets.error, 'Unable to load your tickets.')}</Alert>}

      {tickets.isLoading ? (
        <Box sx={{ minHeight: 300, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(260px, .7fr) minmax(420px, 1.3fr)' }, gap: 3 }}>
          <Stack spacing={2}>
            {(tickets.data ?? []).length === 0 ? (
              <Card><CardContent sx={{ p: 3 }}><Typography sx={{ fontWeight: 800 }}>No tickets yet</Typography><Typography sx={{ color: 'text.secondary', mt: 1 }}>Raise a ticket if you need help with your account or an application.</Typography></CardContent></Card>
            ) : (tickets.data ?? []).map((item) => (
              <Card key={item.id} onClick={() => select(item.id)} sx={{ cursor: 'pointer', borderColor: selectedId === item.id ? 'primary.main' : '#ECECE8', borderWidth: selectedId === item.id ? 2 : 1 }}>
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 2 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, wordBreak: 'break-word' }}>{item.subject}</Typography>
                      <Typography sx={{ color: 'text.secondary', mt: 0.5, fontSize: '0.85rem' }}>Updated {formatDateTime(item.lastMessageAtUtc)} · {item.messageCount} message(s)</Typography>
                    </Box>
                    <Chip size="small" label={ticketStatusLabel(item.status, 'customer')} color={ticketStatusColor(item.status, 'customer')} />
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Stack>

          <Card sx={{ minHeight: 420 }}>
            {!selectedId ? (
              <Box sx={{ minHeight: 420, display: 'grid', placeItems: 'center', px: 3, textAlign: 'center' }}>
                <Typography color="text.secondary">Select or create a ticket to see the conversation.</Typography>
              </Box>
            ) : ticket.isLoading ? (
              <Box sx={{ minHeight: 420, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
            ) : ticket.isError || !ticket.data ? (
              <CardContent><Alert severity="error">{errorMessage(ticket.error, 'Unable to load this ticket.')}</Alert></CardContent>
            ) : (
              <CardContent sx={{ p: { xs: 3, md: 4 } }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 2 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h5" sx={{ fontWeight: 800, wordBreak: 'break-word' }}>{ticket.data.subject}</Typography>
                    <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>Reference {ticket.data.id.slice(0, 8).toUpperCase()}</Typography>
                  </Box>
                  <Chip label={ticketStatusLabel(ticket.data.status, 'customer')} color={ticketStatusColor(ticket.data.status, 'customer')} />
                </Box>
                <Divider sx={{ mb: 3 }} />
                <MessageThread messages={ticket.data.messages} viewer="customer" />
                <Divider sx={{ my: 3 }} />
                {ticket.data.status === 'Resolved' && (
                  <Alert severity="success" sx={{ mb: 2 }}>This ticket is resolved. Replying will reopen it.</Alert>
                )}
                {sendReply.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(sendReply.error, 'Unable to send your reply.')}</Alert>}
                <TextField
                  label="Your reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  multiline
                  minRows={3}
                  fullWidth
                  error={replyTooLong}
                  helperText={`${reply.trim().length}/${MESSAGE_MAX}`}
                />
                <Button sx={{ mt: 1.5 }} variant="contained" endIcon={<SendRounded />} disabled={!reply.trim() || replyTooLong || sendReply.isPending} onClick={() => sendReply.mutate()}>
                  {sendReply.isPending ? 'Sending…' : 'Send reply'}
                </Button>
              </CardContent>
            )}
          </Card>
        </Box>
      )}

      <Dialog open={createOpen} onClose={create.isPending ? undefined : () => setCreateOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" noValidate onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <DialogTitle sx={{ fontWeight: 800 }}>New support ticket</DialogTitle>
          <DialogContent>
            {create.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(create.error, 'Unable to create the ticket.')}</Alert>}
            <Alert severity="info" sx={{ mb: 2 }}>Please do not include passwords or full card numbers in your message.</Alert>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Controller name="subject" control={form.control} render={({ field, fieldState }) => (
                <TextField {...field} label="Subject" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )} />
              <Controller name="applicationId" control={form.control} render={({ field }) => (
                <TextField {...field} select label="Related application (optional)" helperText={applications.isLoading ? 'Loading applications…' : undefined}>
                  <MenuItem value="">None</MenuItem>
                  {(applications.data ?? []).map((app) => (
                    <MenuItem key={app.id} value={app.id}>{app.id.slice(0, 8).toUpperCase()} · {humanize(applicationStatus(app.status))}</MenuItem>
                  ))}
                </TextField>
              )} />
              <Controller name="message" control={form.control} render={({ field, fieldState }) => (
                <TextField {...field} label="How can we help?" multiline minRows={4} error={!!fieldState.error} helperText={fieldState.error?.message ?? `${field.value.trim().length}/${MESSAGE_MAX}`} />
              )} />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            <Button color="secondary" onClick={() => setCreateOpen(false)} disabled={create.isPending}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create ticket'}</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Container>
  )
}
