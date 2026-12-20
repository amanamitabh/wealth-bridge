import { zodResolver } from '@hookform/resolvers/zod'
import { AddRounded } from '@mui/icons-material'
import {
  Alert, Box, Button, ButtonBase, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { apiFetch, errorMessage } from '../../api/client'
import { applicationStatus, type EnumValue } from '../../api/status'
import { customerSupportApi, MESSAGE_MAX, SUBJECT_MAX, SUBJECT_MIN, ticketStatusColor, ticketStatusLabel } from '../../api/support'
import PageHeader from '../../components/PageHeader'
import { canvas, rule } from '../../theme'
import MessageThread from './MessageThread'
import { supportKeys, useCustomerTicket, useCustomerTickets } from './queries'

type ApplicationOption = { id: string; status: EnumValue }

const newTicketSchema = z.object({
  subject: z.string().trim().min(SUBJECT_MIN, `At least ${SUBJECT_MIN} characters.`).max(SUBJECT_MAX, `At most ${SUBJECT_MAX} characters.`),
  applicationId: z.string(),
  message: z.string().trim().min(1, 'Tell us what you need help with.').max(MESSAGE_MAX, `At most ${MESSAGE_MAX} characters.`),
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

  const tickets_ = tickets.data ?? []
  const openNew = () => { create.reset(); setCreateOpen(true) }
  const APP_STATUS: Record<string, string> = { Draft: 'draft', Submitted: 'submitted', KycPending: 'checking your ID', UnderReview: 'in review', InfoRequired: 'action needed', Approved: 'approved', Rejected: 'not approved' }

  return (
    <>
      <PageHeader
        title="Help and support"
        description="Ask us anything about your account or an application. A member of our team replies here, and we email you when they do."
        actions={tickets_.length > 0 && <Button variant="contained" startIcon={<AddRounded />} onClick={openNew}>Ask a question</Button>}
      />

      {tickets.isError && <Alert severity="error" sx={{ mb: 3 }}>{errorMessage(tickets.error, 'Your conversations could not be loaded. Refresh the page to try again.')}</Alert>}

      {tickets.isLoading ? (
        <Box sx={{ minHeight: 240, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
      ) : tickets_.length === 0 ? (
        <Box sx={{ border: `1px dashed ${rule}`, borderRadius: 3, p: { xs: 3, md: 5 }, maxWidth: 560 }}>
          <Typography variant="h3">No conversations yet</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>If something about your account or an application isn't clear, ask us. You'll usually hear back within one working day.</Typography>
          <Button variant="contained" startIcon={<AddRounded />} onClick={openNew}>Ask a question</Button>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px 1fr' }, gap: { xs: 3, md: 5 }, alignItems: 'start' }}>
          <Box component="ul" aria-label="Your conversations" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 0.5 }}>
            {tickets_.map((item) => {
              const selected = selectedId === item.id
              return (
                <li key={item.id}>
                  <ButtonBase
                    onClick={() => select(item.id)}
                    aria-current={selected ? 'true' : undefined}
                    sx={{
                      width: '100%', textAlign: 'left', display: 'block', px: 1.75, py: 1.5, borderRadius: 2,
                      border: '1px solid', borderColor: selected ? rule : 'transparent', backgroundColor: selected ? canvas : 'transparent',
                      '&:hover': { backgroundColor: canvas },
                      '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
                    }}
                  >
                    <Typography sx={{ fontWeight: 650, wordBreak: 'break-word' }}>{item.subject}</Typography>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mt: 0.5 }}>
                      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{new Date(item.lastMessageAtUtc).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Typography>
                      <Chip size="small" label={ticketStatusLabel(item.status, 'customer')} color={ticketStatusColor(item.status, 'customer')} />
                    </Box>
                  </ButtonBase>
                </li>
              )
            })}
          </Box>

          <Box component="section" sx={{ minWidth: 0 }}>
            {!selectedId ? null : ticket.isLoading ? (
              <Box sx={{ minHeight: 240, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
            ) : ticket.isError || !ticket.data ? (
              <Alert severity="error">{errorMessage(ticket.error, 'This conversation could not be loaded.')}</Alert>
            ) : (
              <>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 3 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography component="h2" variant="h2" sx={{ wordBreak: 'break-word' }}>{ticket.data.subject}</Typography>
                    <Typography color="text.secondary" sx={{ mt: 0.5 }}>Reference {ticket.data.id.slice(0, 8).toUpperCase()}</Typography>
                  </Box>
                  <Chip label={ticketStatusLabel(ticket.data.status, 'customer')} color={ticketStatusColor(ticket.data.status, 'customer')} />
                </Box>
                <MessageThread messages={ticket.data.messages} viewer="customer" />
                <Box component="form" onSubmit={(e) => { e.preventDefault(); if (reply.trim() && !replyTooLong) sendReply.mutate() }} sx={{ mt: 3, pt: 3, borderTop: `1px solid ${rule}` }}>
                  {ticket.data.status === 'Resolved' && (
                    <Typography color="text.secondary" sx={{ mb: 1.5 }}>We marked this as resolved. If you reply, we'll pick it up again.</Typography>
                  )}
                  {sendReply.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(sendReply.error, 'Your reply was not sent. Try again.')}</Alert>}
                  <TextField
                    label="Write a reply"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    multiline
                    minRows={3}
                    fullWidth
                    error={replyTooLong}
                    helperText={replyTooLong ? `Keep it under ${MESSAGE_MAX.toLocaleString()} characters.` : ' '}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button type="submit" variant="contained" disabled={!reply.trim() || replyTooLong || sendReply.isPending}>
                      {sendReply.isPending ? 'Sending…' : 'Send reply'}
                    </Button>
                  </Box>
                </Box>
              </>
            )}
          </Box>
        </Box>
      )}

      <Dialog open={createOpen} onClose={create.isPending ? undefined : () => setCreateOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" noValidate onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <DialogTitle>Ask a question</DialogTitle>
          <DialogContent>
            {create.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(create.error, 'Your question was not sent. Try again.')}</Alert>}
            <Typography color="text.secondary" sx={{ mb: 2 }}>Please don't include passwords or full card numbers.</Typography>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Controller name="subject" control={form.control} render={({ field, fieldState }) => (
                <TextField {...field} label="Subject" placeholder="For example, which documents do I need?" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )} />
              <Controller name="applicationId" control={form.control} render={({ field }) => (
                <TextField {...field} select label="Is this about an application?" helperText={applications.isLoading ? 'Loading your applications…' : undefined}>
                  <MenuItem value="">No, it's a general question</MenuItem>
                  {(applications.data ?? []).map((app) => {
                    const status = applicationStatus(app.status)
                    return <MenuItem key={app.id} value={app.id}>WB-{app.id.slice(0, 8).toUpperCase()} ({APP_STATUS[status] ?? status})</MenuItem>
                  })}
                </TextField>
              )} />
              <Controller name="message" control={form.control} render={({ field, fieldState }) => (
                <TextField {...field} label="Your question" multiline minRows={4} error={!!fieldState.error} helperText={fieldState.error?.message} />
              )} />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCreateOpen(false)} disabled={create.isPending}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={create.isPending}>{create.isPending ? 'Sending…' : 'Send question'}</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  )
}
