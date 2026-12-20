import { CheckCircleRounded, CancelRounded, VisibilityRounded } from '@mui/icons-material'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Tooltip } from '@mui/material'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { reviewerApi, type KycQueueItem } from '../../api/reviewer'
import { documentStatus } from '../../api/status'
import { reviewKeys } from './queries'

type Props = {
  document: Pick<KycQueueItem, 'id' | 'applicationId' | 'status'>
  /** Normalized status of the owning application, or undefined if it has left the review queue. */
  applicationStatus: string | undefined
  onMessage: (severity: 'success' | 'warning' | 'error', message: string) => void
}

const CONFLICT = 'This document or its application changed since the page loaded. The latest state has been loaded.'

/**
 * View / verify / reject controls for one KYC document. Availability mirrors the backend:
 * - verify: document ScanPassed and application Submitted, KycPending or UnderReview;
 * - reject: document Quarantined or ScanPassed and application UnderReview (it moves the application to InfoRequired).
 */
export default function KycDocumentActions({ document, applicationStatus, onMessage }: Props) {
  const queryClient = useQueryClient()
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [viewing, setViewing] = useState(false)

  const status = documentStatus(document.status)
  const appOpen = applicationStatus === 'Submitted' || applicationStatus === 'KycPending' || applicationStatus === 'UnderReview'
  const canVerify = status === 'ScanPassed' && appOpen
  const rejectableDoc = status === 'ScanPassed' || status === 'Quarantined'
  const canReject = rejectableDoc && applicationStatus === 'UnderReview'
  const rejectHint = !rejectableDoc
    ? ''
    : applicationStatus === 'Submitted' || applicationStatus === 'KycPending'
      ? 'Start the application review before rejecting a document.'
      : !appOpen ? 'The application is no longer open for review.' : ''

  const fail = (caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 409) {
      onMessage('warning', CONFLICT)
      void queryClient.invalidateQueries({ queryKey: reviewKeys.all })
    } else {
      onMessage('error', errorMessage(caught, fallback))
    }
  }

  const verify = useMutation({
    mutationFn: () => reviewerApi.verifyDocument(document.id),
    onSuccess: async () => {
      onMessage('success', 'Document verified. The application is now under review.')
      await queryClient.invalidateQueries({ queryKey: reviewKeys.all })
    },
    onError: (e) => fail(e, 'Unable to verify the document.'),
  })

  const reject = useMutation({
    mutationFn: (value: string) => reviewerApi.rejectDocument(document.id, value),
    onSuccess: async () => {
      setRejectOpen(false)
      onMessage('success', 'Document rejected. The customer has been asked for more information.')
      await queryClient.invalidateQueries({ queryKey: reviewKeys.all })
    },
    onError: (e) => {
      setRejectOpen(false)
      fail(e, 'Unable to reject the document.')
    },
  })

  // Fetching the detail returns a 5-minute presigned URL and writes a document-view audit entry,
  // so it is only requested on an explicit click. The tab is opened synchronously to avoid popup blockers.
  const view = async () => {
    const tab = window.open('about:blank', '_blank')
    setViewing(true)
    try {
      const detail = await reviewerApi.document(document.id)
      if (tab) {
        tab.opener = null
        tab.location.href = detail.downloadUrl
      } else {
        window.location.assign(detail.downloadUrl)
      }
    } catch (caught) {
      tab?.close()
      fail(caught, 'Unable to open the document.')
    } finally {
      setViewing(false)
    }
  }

  const submitReject = () => {
    const trimmed = reason.trim()
    if (!trimmed) return setReasonError('A rejection reason is required.')
    if (trimmed.length > 500) return setReasonError('Keep the reason under 500 characters.')
    reject.mutate(trimmed)
  }

  const busy = verify.isPending || reject.isPending

  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
      <Button size="small" startIcon={<VisibilityRounded />} onClick={view} disabled={viewing}>View</Button>
      {status === 'ScanPassed' && (
        <Button size="small" color="success" variant="outlined" startIcon={<CheckCircleRounded />} disabled={!canVerify || busy} onClick={() => verify.mutate()}>
          {verify.isPending ? 'Verifying…' : 'Verify'}
        </Button>
      )}
      {rejectableDoc && (
        <Tooltip title={rejectHint}>
          <span>
            <Button size="small" color="error" variant="outlined" startIcon={<CancelRounded />} disabled={!canReject || busy}
              onClick={() => { setReason(''); setReasonError(''); setRejectOpen(true) }}>
              Reject
            </Button>
          </span>
        </Tooltip>
      )}

      <Dialog open={rejectOpen} onClose={reject.isPending ? undefined : () => setRejectOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 800 }}>Reject document</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>Rejecting moves the application to Info Required and notifies the customer with this reason.</Alert>
          <TextField
            autoFocus
            label="Reason (sent to the customer)"
            value={reason}
            onChange={(e) => { setReason(e.target.value); setReasonError('') }}
            multiline
            minRows={3}
            fullWidth
            error={!!reasonError}
            helperText={reasonError || `${reason.trim().length}/500`}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="secondary" onClick={() => setRejectOpen(false)} disabled={reject.isPending}>Cancel</Button>
          <Button color="error" variant="contained" onClick={submitReject} disabled={reject.isPending}>
            {reject.isPending ? 'Rejecting…' : 'Reject document'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
