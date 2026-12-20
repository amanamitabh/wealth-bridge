import { ArrowForwardRounded, AddRounded, RefreshRounded } from '@mui/icons-material'
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { apiFetch } from '../api/client'

type Product = {
  id: string
  name: string
  code: string
  description: string
  minimumIncome: number
}

type StatusValue = string | number

type ApplicationSummary = {
  id: string
  productId: string
  status: StatusValue
  createdAtUtc: string
  updatedAtUtc: string
}

type TimelineEntry = {
  status: StatusValue
  reason: string | null
  createdAtUtc: string
}

type ApplicationDetail = ApplicationSummary & {
  formDataJson: unknown
  timeline: TimelineEntry[]
}

const statusNames = ['Draft', 'Submitted', 'KycPending', 'UnderReview', 'InfoRequired', 'Approved', 'Rejected'] as const

const normalizeStatus = (status: StatusValue): string => {
  if (typeof status === 'number') return statusNames[status] ?? 'Unknown'
  const numeric = Number(status)
  if (status !== '' && Number.isInteger(numeric) && numeric >= 0 && numeric < statusNames.length) {
    return statusNames[numeric]
  }
  return status
}

const statusColor = (status: StatusValue) => {
  const normalized = normalizeStatus(status)
  if (normalized === 'Approved') return 'success' as const
  if (normalized === 'Rejected') return 'error' as const
  if (normalized === 'UnderReview' || normalized === 'KycPending') return 'warning' as const
  if (normalized === 'InfoRequired') return 'info' as const
  return 'default' as const
}

const displayStatus = (status: StatusValue) =>
  normalizeStatus(status).replace(/([A-Z])/g, ' $1').trim()

/** Customer-facing explanation of where the application stands and what happens next. */
function StatusOutcome({ detail }: { detail: ApplicationDetail }) {
  const status = normalizeStatus(detail.status)
  const reason = [...detail.timeline].reverse().find((entry) => normalizeStatus(entry.status) === status)?.reason
  switch (status) {
    case 'Submitted':
      return <Alert severity="info" sx={{ mb: 3 }}>Application submitted. Next step: upload your KYC documents on the KYC documents page.</Alert>
    case 'KycPending':
      return <Alert severity="info" sx={{ mb: 3 }}>Your documents have been received and are waiting for a reviewer.</Alert>
    case 'UnderReview':
      return <Alert severity="warning" sx={{ mb: 3 }}>A reviewer is assessing your application. We will email you when a decision is made.</Alert>
    case 'InfoRequired':
      return (
        <Alert severity="info" sx={{ mb: 3 }}>
          <AlertTitle>More information needed</AlertTitle>
          {reason ?? 'Our review team needs more information to continue.'}
          <Box sx={{ mt: 1.5 }}>
            <Button component={RouterLink} to={`/kyc?application=${detail.id}`} variant="contained" size="small">Upload documents</Button>
          </Box>
        </Alert>
      )
    case 'Approved':
      return (
        <Alert severity="success" sx={{ mb: 3 }}>
          <AlertTitle>Application approved</AlertTitle>
          {reason ?? 'Congratulations, your application has been approved.'}
        </Alert>
      )
    case 'Rejected':
      return (
        <Alert severity="error" sx={{ mb: 3 }}>
          <AlertTitle>Application not approved</AlertTitle>
          {reason ?? 'Unfortunately we are unable to approve this application.'}
        </Alert>
      )
    default:
      return null
  }
}

export default function ApplicationsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ApplicationDetail | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])

  const loadApplications = async () => {
    setLoading(true)
    setError('')
    try {
      const [productItems, applicationItems] = await Promise.all([
        apiFetch<Product[]>('/api/products'),
        apiFetch<ApplicationSummary[]>('/api/applications'),
      ])
      setProducts(productItems)
      setApplications(applicationItems)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load applications.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadApplications()
  }, [])

  const openApplication = async (id: string) => {
    setSelectedId(id)
    setDetailLoading(true)
    setError('')
    try {
      setDetail(await apiFetch<ApplicationDetail>(`/api/applications/${id}`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load application details.')
    } finally {
      setDetailLoading(false)
    }
  }

  const createApplication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const productId = String(form.get('productId'))
    const purpose = String(form.get('purpose') || '')
    const targetAmount = String(form.get('targetAmount') || '')

    try {
      const created = await apiFetch<{ id: string; status: string }>('/api/applications', {
        method: 'POST',
        body: JSON.stringify({ productId, formData: { purpose, targetAmount: targetAmount ? Number(targetAmount) : null } }),
      })
      setCreateOpen(false)
      await loadApplications()
      await openApplication(created.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create application.')
    } finally {
      setSaving(false)
    }
  }

  const updateDraft = async (event: FormEvent<HTMLFormElement>) => {
    if (!detail) return
    event.preventDefault()
    setSaving(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const purpose = String(form.get('purpose') || '')
    const targetAmount = String(form.get('targetAmount') || '')

    try {
      await apiFetch(`/api/applications/${detail.id}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ formData: { purpose, targetAmount: targetAmount ? Number(targetAmount) : null } }),
      })
      await openApplication(detail.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update draft.')
    } finally {
      setSaving(false)
    }
  }

  const submitApplication = async () => {
    if (!detail) return
    setSaving(true)
    setError('')
    const annualIncome = window.prompt('Enter your annual income for eligibility review')
    if (!annualIncome) {
      setSaving(false)
      return
    }

    try {
      await apiFetch(`/api/applications/${detail.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ annualIncome: Number(annualIncome) }),
      })
      await loadApplications()
      await openApplication(detail.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to submit application.')
    } finally {
      setSaving(false)
    }
  }

  const formValues = (detail?.formDataJson as { purpose?: string; targetAmount?: number | null } | null) ?? {}

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, mb: 4, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box>
          <Typography component="h1" variant="h3" sx={{ fontWeight: 800, mb: 0.5 }}>Applications</Typography>
          <Typography sx={{ color: 'text.secondary' }}>Choose a product and track its review progress.</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<RefreshRounded />} onClick={loadApplications}>Refresh</Button>
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => setCreateOpen(true)} disabled={!products.length}>New application</Button>
        </Stack>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ minHeight: 300, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(280px, .75fr) minmax(420px, 1.25fr)' }, gap: 3 }}>
          <Stack spacing={2}>
            {applications.length === 0 ? (
              <Card><CardContent sx={{ p: 3 }}><Typography sx={{ fontWeight: 800 }}>No applications yet</Typography><Typography sx={{ color: 'text.secondary', mt: 1 }}>Create your first application to begin.</Typography></CardContent></Card>
            ) : applications.map((application) => {
              const product = productById.get(application.productId)
              return (
                <Card key={application.id} onClick={() => openApplication(application.id)} sx={{ cursor: 'pointer', borderColor: selectedId === application.id ? 'primary.main' : '#ECECE8', borderWidth: selectedId === application.id ? 2 : 1 }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 2 }}>
                      <Box><Typography sx={{ fontWeight: 800 }}>{product?.name ?? 'Wealth product'}</Typography><Typography sx={{ color: 'text.secondary', mt: 0.5, fontSize: '0.85rem' }}>{new Date(application.createdAtUtc).toLocaleDateString()}</Typography></Box>
                      <Chip label={displayStatus(application.status)} color={statusColor(application.status)} size="small" />
                    </Box>
                  </CardContent>
                </Card>
              )
            })}
          </Stack>

          <Card sx={{ minHeight: 420 }}>
            {detailLoading ? (
              <Box sx={{ minHeight: 420, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
            ) : detail ? (
              <CardContent sx={{ p: { xs: 3, md: 4 } }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 2 }}>
                  <Box><Typography variant="h5" sx={{ fontWeight: 800 }}>{productById.get(detail.productId)?.name ?? 'Application'}</Typography><Typography sx={{ color: 'text.secondary', mt: 0.5 }}>Reference {detail.id.slice(0, 8).toUpperCase()}</Typography></Box>
                  <Chip label={displayStatus(detail.status)} color={statusColor(detail.status)} />
                </Box>

                <StatusOutcome detail={detail} />

                {normalizeStatus(detail.status) === 'Draft' ? (
                  <Box component="form" onSubmit={updateDraft} sx={{ mb: 4 }}>
                    <Typography variant="h6" sx={{ mb: 2, fontWeight: 800 }}>Application details</Typography>
                    <Stack spacing={2}>
                      <TextField name="purpose" label="Purpose of application" defaultValue={formValues.purpose ?? ''} multiline minRows={2} />
                      <TextField name="targetAmount" label="Target amount" type="number" defaultValue={formValues.targetAmount ?? ''} />
                    </Stack>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2 }}>
                      <Button type="submit" variant="outlined" disabled={saving}>Save draft</Button>
                      <Button variant="contained" endIcon={<ArrowForwardRounded />} onClick={submitApplication} disabled={saving}>Submit application</Button>
                    </Stack>
                  </Box>
                ) : (
                  <Box sx={{ mb: 4 }}>
                    <Typography variant="h6" sx={{ mb: 1, fontWeight: 800 }}>Submitted details</Typography>
                    <Typography sx={{ color: 'text.secondary' }}>{formValues.purpose || 'No purpose recorded.'}</Typography>
                  </Box>
                )}

                <Divider sx={{ mb: 3 }} />
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 800 }}>Status timeline</Typography>
                <Stack spacing={1.5}>
                  {detail.timeline.map((entry, index) => (
                    <Box key={`${entry.status}-${index}`} sx={{ borderLeft: '3px solid', borderColor: index === detail.timeline.length - 1 ? 'primary.main' : '#D9D9D5', pl: 2, py: 0.5 }}>
                      <Typography sx={{ fontWeight: 800 }}>{displayStatus(entry.status)}</Typography>
                      {entry.reason && <Typography sx={{ color: normalizeStatus(entry.status) === 'Rejected' ? 'error.main' : 'text.primary', mt: 0.25 }}>{entry.reason}</Typography>}
                      <Typography sx={{ color: 'text.secondary', fontSize: '0.82rem', mt: 0.25 }}>{new Date(entry.createdAtUtc).toLocaleString()}</Typography>
                    </Box>
                  ))}
                </Stack>
              </CardContent>
            ) : (
              <Box sx={{ minHeight: 420, display: 'grid', placeItems: 'center', px: 3, textAlign: 'center' }}>
                <Box><Typography variant="h6" sx={{ fontWeight: 800 }}>Select an application</Typography><Typography sx={{ color: 'text.secondary', mt: 1 }}>Choose an item to view status and timeline details.</Typography></Box>
              </Box>
            )}
          </Card>
        </Box>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={createApplication}>
          <DialogTitle sx={{ fontWeight: 800 }}>Start a new application</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField name="productId" label="Product" select required>
                {products.map((product) => <MenuItem key={product.id} value={product.id}>{product.name} — minimum income {product.minimumIncome.toLocaleString()}</MenuItem>)}
              </TextField>
              <TextField name="purpose" label="Purpose of application" multiline minRows={3} />
              <TextField name="targetAmount" label="Target amount" type="number" />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            <Button onClick={() => setCreateOpen(false)} color="secondary">Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>Create draft</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Container>
  )
}
