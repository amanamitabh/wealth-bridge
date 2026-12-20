import { ArrowBackRounded, GavelRounded, PlayArrowRounded } from '@mui/icons-material'
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider, Stack, Typography } from '@mui/material'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { reviewerApi, type ReviewDecision } from '../../api/reviewer'
import { applicationStatus, applicationStatusColor, documentStatus, formatDateTime, humanize } from '../../api/status'
import DecisionDialog from './DecisionDialog'
import KycDocumentsPanel from './KycDocumentsPanel'
import ReviewLayout from './ReviewLayout'
import { reviewKeys, shortId, useDocumentQueue, useProductNames, useReviewApplication } from './queries'

const CONFLICT_MESSAGE = 'This application changed since you opened it. The latest state has been loaded; please check it and try again.'

function parseFormData(raw: unknown): Array<[string, string]> {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    return Object.entries(value as Record<string, unknown>).map(([k, v]) => [
      humanize(k.charAt(0).toUpperCase() + k.slice(1)),
      v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v),
    ])
  } catch {
    return []
  }
}

export default function ApplicationReviewPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const application = useReviewApplication(id)
  const documents = useDocumentQueue()
  const productName = useProductNames()
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState<{ severity: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const [decisionOpen, setDecisionOpen] = useState(false)

  const appDocuments = useMemo(
    () => (documents.data ?? []).filter((d) => d.applicationId === id && documentStatus(d.status) !== 'Pending'),
    [documents.data, id],
  )

  const handleError = (caught: unknown, fallback: string) => {
    if (caught instanceof ApiError && caught.status === 409) {
      setActionError(CONFLICT_MESSAGE)
      void queryClient.invalidateQueries({ queryKey: reviewKeys.all })
    } else {
      setActionError(errorMessage(caught, fallback))
    }
  }

  const onSuccess = () => {
    setActionError('')
    return queryClient.invalidateQueries({ queryKey: reviewKeys.all })
  }

  const startReview = useMutation({
    mutationFn: () => reviewerApi.startReview(id),
    onSuccess,
    onError: (e) => handleError(e, 'Unable to start the review.'),
  })

  const decide = useMutation({
    mutationFn: ({ decision, reason }: { decision: ReviewDecision; reason: string | null }) => reviewerApi.decide(id, decision, reason),
    onSuccess: async () => {
      setDecisionOpen(false)
      await onSuccess()
    },
    onError: (e) => {
      // Stale state: close the dialog and show the conflict on the page. Validation errors stay in the dialog.
      if (e instanceof ApiError && e.status === 409) setDecisionOpen(false)
      handleError(e, 'Unable to save the decision.')
    },
  })

  if (application.isLoading) {
    return <ReviewLayout title="Application"><Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box></ReviewLayout>
  }

  if (application.isError || !application.data) {
    const notFound = application.error instanceof ApiError && application.error.status === 404
    return (
      <ReviewLayout title="Application">
        <Alert severity={notFound ? 'info' : 'error'} action={<Button component={RouterLink} to="/review">Back to queue</Button>}>
          {notFound ? 'This application does not exist.' : errorMessage(application.error, 'Unable to load the application.')}
        </Alert>
      </ReviewLayout>
    )
  }

  const app = application.data
  const status = applicationStatus(app.status)
  const formData = parseFormData(app.formDataJson)
  const unverified = appDocuments.filter((d) => documentStatus(d.status) !== 'Verified')
  const decisionWarnings = [
    ...(appDocuments.length === 0 ? ['No KYC documents have been uploaded for this application.'] : []),
    ...(unverified.length > 0 ? [`${unverified.length} KYC document(s) are not verified yet.`] : []),
  ]

  return (
    <ReviewLayout
      title={productName(app.productId)}
      subtitle={`Application ${shortId(app.id)} · Customer ${shortId(app.customerUserId)}`}
      actions={<Button component={RouterLink} to="/review" startIcon={<ArrowBackRounded />}>Queue</Button>}
    >
      {actionError && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setActionError('')}>{actionError}</Alert>}
      {notice && <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice.text}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 360px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: { xs: 3, md: 4 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>Application details</Typography>
                <Chip label={humanize(status)} color={applicationStatusColor(app.status)} />
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: '160px 1fr', rowGap: 1, columnGap: 2 }}>
                <Typography color="text.secondary">Created</Typography><Typography>{formatDateTime(app.createdAtUtc)}</Typography>
                <Typography color="text.secondary">Last updated</Typography><Typography>{formatDateTime(app.updatedAtUtc)}</Typography>
                {formData.map(([label, value]) => (
                  <Box key={label} sx={{ display: 'contents' }}>
                    <Typography color="text.secondary">{label}</Typography>
                    <Typography sx={{ wordBreak: 'break-word' }}>{value}</Typography>
                  </Box>
                ))}
              </Box>
              {formData.length === 0 && <Typography color="text.secondary" sx={{ mt: 2 }}>No additional form data was provided.</Typography>}
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: { xs: 3, md: 4 } }}>
              <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>Timeline</Typography>
              <Stack divider={<Divider flexItem />} spacing={1.5}>
                {app.timeline.map((entry, index) => (
                  <Box key={`${entry.createdAtUtc}-${index}`}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                      <Chip size="small" label={humanize(applicationStatus(entry.status))} color={applicationStatusColor(entry.status)} />
                      <Typography variant="body2" color="text.secondary">{formatDateTime(entry.createdAtUtc)}</Typography>
                    </Box>
                    {entry.reason && <Typography variant="body2" sx={{ mt: 0.75 }}>{entry.reason}</Typography>}
                  </Box>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Stack>

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, mb: 1 }}>Review actions</Typography>
              {(status === 'Submitted' || status === 'KycPending') && (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Verifying a KYC document also moves the application to Under Review. Start the review directly to reject documents or decide without them.
                  </Typography>
                  <Button fullWidth variant="contained" startIcon={<PlayArrowRounded />} disabled={startReview.isPending} onClick={() => startReview.mutate()}>
                    {startReview.isPending ? 'Starting…' : 'Start review'}
                  </Button>
                </>
              )}
              {status === 'UnderReview' && (
                <Button fullWidth variant="contained" startIcon={<GavelRounded />} onClick={() => { decide.reset(); setDecisionOpen(true) }}>
                  Record decision
                </Button>
              )}
              {status === 'InfoRequired' && <Alert severity="info">Waiting for the customer to provide more information.</Alert>}
              {(status === 'Approved' || status === 'Rejected') && <Alert severity={status === 'Approved' ? 'success' : 'error'}>This application has been {status.toLowerCase()}. No further actions.</Alert>}
            </CardContent>
          </Card>
          <KycDocumentsPanel
            documents={appDocuments}
            applicationStatus={status}
            loading={documents.isLoading}
            onMessage={(severity, text) => { setActionError(''); setNotice({ severity, text }) }}
          />
        </Stack>
      </Box>

      <DecisionDialog
        open={decisionOpen}
        submitting={decide.isPending}
        error={decide.isError && !(decide.error instanceof ApiError && decide.error.status === 409) ? errorMessage(decide.error, 'Unable to save the decision.') : ''}
        warnings={decisionWarnings}
        onClose={() => setDecisionOpen(false)}
        onSubmit={(decision, reason) => decide.mutate({ decision, reason })}
      />
    </ReviewLayout>
  )
}
