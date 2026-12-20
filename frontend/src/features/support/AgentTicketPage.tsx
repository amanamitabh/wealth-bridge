import { ArrowBackRounded, CheckCircleRounded, PriorityHighRounded, SendRounded } from '@mui/icons-material'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, Stack, TextField, Typography,
} from '@mui/material'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { formatDateTime, humanize } from '../../api/status'
import {
  agentSupportApi, ESCALATION_REASON_MAX, MESSAGE_MAX, ticketStatusColor, ticketStatusLabel, type NextBestAction,
} from '../../api/support'
import { useAuth } from '../../auth/AuthContext'
import AgentLayout from './AgentLayout'
import AssistPanel from './AssistPanel'
import MessageThread from './MessageThread'
import { supportKeys, useAgentTicket } from './queries'

const TEMPLATES: Partial<Record<NextBestAction, string>> = {
  REQUEST_DOCUMENT:
    'To move things forward, could you please upload the following on the KYC documents page of the portal: [document name]. We accept PDF, JPEG and PNG files up to 10 MB.',
  SCHEDULE_CALLBACK:
    "We'd be glad to give you a call. Please reply with a couple of dates and times that suit you, and we'll arrange it.",
}

const assistErrorMessage = (caught: unknown) => {
  if (caught instanceof ApiError && caught.status === 429) return 'You have reached the limit of AI analyses for now. Please wait a minute and try again.'
  if (caught instanceof ApiError && caught.status === 503) return caught.message
  return errorMessage(caught, 'The AI assistant could not analyse this ticket. You can still reply manually.')
}

const CONFLICT = 'This ticket changed while you were working on it. The latest version has been loaded.'

/** Remount per ticket so the reply draft and AI result never carry over between tickets. */
export default function AgentTicketPage() {
  const { id = '' } = useParams()
  return <AgentTicketWorkspace key={id} id={id} />
}

function AgentTicketWorkspace({ id }: { id: string }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const ticket = useAgentTicket(id)
  const [reply, setReply] = useState('')
  const [notice, setNotice] = useState<{ severity: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const [escalateOpen, setEscalateOpen] = useState(false)
  const [escalationReason, setEscalationReason] = useState('')
  const [resolveOpen, setResolveOpen] = useState(false)
  const [analysedAtCount, setAnalysedAtCount] = useState<number | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: supportKeys.agentAll })

  const onMutationError = (fallback: string) => (caught: unknown) => {
    if (caught instanceof ApiError && caught.status === 409) {
      setNotice({ severity: 'warning', text: CONFLICT })
      void refresh()
    } else {
      setNotice({ severity: 'error', text: errorMessage(caught, fallback) })
    }
  }

  const assist = useMutation({
    mutationFn: () => agentSupportApi.assist(id),
    onSuccess: () => setAnalysedAtCount(ticket.data?.messages.length ?? null),
  })

  const send = useMutation({
    mutationFn: () => agentSupportApi.reply(id, reply.trim()),
    onSuccess: async () => {
      setReply('')
      setNotice({ severity: 'success', text: 'Reply sent. The customer will be notified by email.' })
      await refresh()
    },
    onError: onMutationError('Unable to send the reply.'),
  })

  const escalate = useMutation({
    mutationFn: () => agentSupportApi.escalate(id, escalationReason.trim() || null),
    onSuccess: async () => {
      setEscalateOpen(false)
      setNotice({ severity: 'success', text: 'Ticket escalated.' })
      await refresh()
    },
    onError: (caught) => {
      setEscalateOpen(false)
      onMutationError('Unable to escalate the ticket.')(caught)
    },
  })

  const resolve = useMutation({
    mutationFn: () => agentSupportApi.resolve(id),
    onSuccess: async () => {
      setResolveOpen(false)
      setNotice({ severity: 'success', text: 'Ticket resolved. The customer will be notified by email.' })
      await refresh()
    },
    onError: (caught) => {
      setResolveOpen(false)
      onMutationError('Unable to resolve the ticket.')(caught)
    },
  })

  const sentimentByMessage = useMemo(
    () => new Map((assist.data?.sentiment.messages ?? []).map((m) => [m.messageId, { label: m.label, score: m.score }])),
    [assist.data],
  )

  if (ticket.isLoading) {
    return <AgentLayout title="Ticket"><Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box></AgentLayout>
  }
  if (ticket.isError || !ticket.data) {
    const notFound = ticket.error instanceof ApiError && ticket.error.status === 404
    return (
      <AgentLayout title="Ticket">
        <Alert severity={notFound ? 'info' : 'error'} action={<Button component={RouterLink} to="/agent">Back to queue</Button>}>
          {notFound ? 'This ticket does not exist.' : errorMessage(ticket.error, 'Unable to load the ticket.')}
        </Alert>
      </AgentLayout>
    )
  }

  const t = ticket.data
  const resolved = t.status === 'Resolved'
  const replyLength = reply.trim().length
  const stale = analysedAtCount !== null && analysedAtCount !== t.messages.length

  const appendToReply = (text: string) => setReply((current) => (current.trim() ? `${current.trimEnd()}\n\n${text}` : text))

  const onAction = (action: NextBestAction, reason: string) => {
    if (action === 'ESCALATE_TO_REVIEWER') {
      setEscalationReason(reason.slice(0, ESCALATION_REASON_MAX))
      setEscalateOpen(true)
      return
    }
    const template = TEMPLATES[action]
    if (template) appendToReply(template)
  }

  return (
    <AgentLayout
      title={t.subject}
      subtitle={<>Customer {t.customerEmail ?? t.customerUserId.slice(0, 8)} · opened {formatDateTime(t.createdAtUtc)}</>}
      actions={<Button component={RouterLink} to="/agent" startIcon={<ArrowBackRounded />}>Queue</Button>}
    >
      {notice && <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice.text}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 380px' }, gap: 3, alignItems: 'start' }}>
        <Card>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
              <Chip label={ticketStatusLabel(t.status, 'agent')} color={ticketStatusColor(t.status, 'agent')} />
              {t.isEscalated && <Chip color="error" icon={<PriorityHighRounded />} label="Escalated" />}
              {t.application && <Chip variant="outlined" label={`Application ${t.application.id.slice(0, 8)} · ${humanize(t.application.status)}`} />}
            </Box>
            {t.isEscalated && t.escalationReason && <Alert severity="error" sx={{ mb: 2 }}>Escalation reason: {t.escalationReason}</Alert>}

            <MessageThread messages={t.messages} viewer="agent" currentUserId={user?.userId} sentiment={sentimentByMessage} />

            <Divider sx={{ my: 3 }} />
            {resolved ? (
              <Alert severity="success">This ticket is resolved. It reopens automatically if the customer replies.</Alert>
            ) : (
              <>
                <TextField
                  label="Reply to customer"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  multiline
                  minRows={5}
                  fullWidth
                  error={replyLength > MESSAGE_MAX}
                  helperText={`${replyLength}/${MESSAGE_MAX} · Replace any [PLACEHOLDER] text before sending.`}
                />
                <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
                  <Button variant="contained" endIcon={<SendRounded />} disabled={!replyLength || replyLength > MESSAGE_MAX || send.isPending} onClick={() => send.mutate()}>
                    {send.isPending ? 'Sending…' : 'Send reply'}
                  </Button>
                  {reply && <Button color="secondary" onClick={() => setReply('')}>Clear</Button>}
                </Box>
              </>
            )}
          </CardContent>
        </Card>

        <Stack spacing={3}>
          <AssistPanel
            result={assist.data}
            loading={assist.isPending}
            error={assist.isError ? assistErrorMessage(assist.error) : ''}
            stale={stale}
            replyHasText={!!reply.trim()}
            canReply={!resolved}
            canEscalate={!resolved && !t.isEscalated}
            onAnalyse={() => assist.mutate()}
            onUseDraft={setReply}
            onAction={onAction}
          />
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>Ticket actions</Typography>
              <Stack spacing={1}>
                <Button variant="outlined" color="error" startIcon={<PriorityHighRounded />} disabled={resolved || t.isEscalated}
                  onClick={() => { setEscalationReason(''); setEscalateOpen(true) }}>
                  {t.isEscalated ? 'Already escalated' : 'Escalate'}
                </Button>
                <Button variant="outlined" color="success" startIcon={<CheckCircleRounded />} disabled={resolved} onClick={() => setResolveOpen(true)}>
                  {resolved ? 'Resolved' : 'Mark as resolved'}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Box>

      <Dialog open={escalateOpen} onClose={escalate.isPending ? undefined : () => setEscalateOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 800 }}>Escalate ticket</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2 }}>Escalated tickets are flagged and shown first in the queue. The customer does not see this.</Typography>
          <TextField
            label="Reason (internal, optional)"
            value={escalationReason}
            onChange={(e) => setEscalationReason(e.target.value)}
            multiline
            minRows={3}
            fullWidth
            error={escalationReason.trim().length > ESCALATION_REASON_MAX}
            helperText={`${escalationReason.trim().length}/${ESCALATION_REASON_MAX}`}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="secondary" onClick={() => setEscalateOpen(false)} disabled={escalate.isPending}>Cancel</Button>
          <Button color="error" variant="contained" disabled={escalate.isPending || escalationReason.trim().length > ESCALATION_REASON_MAX} onClick={() => escalate.mutate()}>
            {escalate.isPending ? 'Escalating…' : 'Escalate'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={resolveOpen} onClose={resolve.isPending ? undefined : () => setResolveOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>Resolve ticket?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">The customer is notified by email. If they reply, the ticket reopens.</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="secondary" onClick={() => setResolveOpen(false)} disabled={resolve.isPending}>Cancel</Button>
          <Button color="success" variant="contained" disabled={resolve.isPending} onClick={() => resolve.mutate()}>
            {resolve.isPending ? 'Resolving…' : 'Resolve'}
          </Button>
        </DialogActions>
      </Dialog>
    </AgentLayout>
  )
}
