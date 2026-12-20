import { AddRounded } from '@mui/icons-material'
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { apiFetch } from '../api/client'
import { formatDateTime } from '../api/status'
import PageHeader from '../components/PageHeader'
import Timeline from '../components/Timeline'
import { canvas, rule } from '../theme'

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

// Customer-facing names for each status; the reviewer screens keep the internal ones.
const CUSTOMER_STATUS: Record<string, string> = {
  Draft: 'Draft',
  Submitted: 'Submitted',
  KycPending: 'Checking your ID',
  UnderReview: 'In review',
  InfoRequired: 'Action needed',
  Approved: 'Approved',
  Rejected: 'Not approved',
}

const displayStatus = (status: StatusValue) => {
  const normalized = normalizeStatus(status)
  return CUSTOMER_STATUS[normalized] ?? normalized.replace(/([A-Z])/g, ' $1').trim()
}

/** Customer-facing explanation of where the application stands and what happens next. */
function StatusOutcome({ detail }: { detail: ApplicationDetail }) {
  const status = normalizeStatus(detail.status)
  const reason = [...detail.timeline].reverse().find((entry) => normalizeStatus(entry.status) === status)?.reason
  switch (status) {
    case 'Submitted':
      return (
        <Alert severity="info" sx={{ mb: 3 }}>
          Next, upload your photo ID and proof of address so we can check who you are.
          <Box sx={{ mt: 1.25 }}>
            <Button component={RouterLink} to={`/kyc?application=${detail.id}`} size="small" variant="contained">Upload documents</Button>
          </Box>
        </Alert>
      )
    case 'KycPending':
      return <Alert severity="info" sx={{ mb: 3 }}>We have your documents and are checking them. You don't need to do anything right now.</Alert>
    case 'UnderReview':
      return <Alert severity="info" sx={{ mb: 3 }}>A member of our compliance team is reviewing your application. We'll email you when there's a decision.</Alert>
    case 'InfoRequired':
      return (
        <Alert severity="info" sx={{ mb: 3 }}>
          <AlertTitle>We need something else from you</AlertTitle>
          {reason ?? 'Our review team needs more information before they can continue.'}
          <Box sx={{ mt: 1.25 }}>
            <Button component={RouterLink} to={`/kyc?application=${detail.id}`} variant="contained" size="small">Upload documents</Button>
          </Box>
        </Alert>
      )
    case 'Approved':
      return (
        <Alert severity="success" sx={{ mb: 3 }}>
          <AlertTitle>Your application is approved</AlertTitle>
          {reason ?? 'Your account is being set up. We will email you the details.'}
        </Alert>
      )
    case 'Rejected':
      return (
        <Alert severity="error" sx={{ mb: 3 }}>
          <AlertTitle>We can't approve this application</AlertTitle>
          {reason ?? 'Contact support if you would like to talk through the decision.'}
        </Alert>
      )
    default:
      return null
  }
}

type FormValues = { purpose?: string; targetAmount?: number | null }

// The API stores the form as JSON text; older responses may already be an object.
const parseFormValues = (raw: unknown): FormValues => {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    return value && typeof value === 'object' && !Array.isArray(value) ? value as FormValues : {}
  } catch {
    return {}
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
  const [submitOpen, setSubmitOpen] = useState(false)

  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])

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

  const loadApplications = async (openFirst = false) => {
    setLoading(true)
    setError('')
    try {
      const [productItems, applicationItems] = await Promise.all([
        apiFetch<Product[]>('/api/products'),
        apiFetch<ApplicationSummary[]>('/api/applications'),
      ])
      setProducts(productItems)
      setApplications(applicationItems)
      if (openFirst && applicationItems[0]) void openApplication(applicationItems[0].id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load applications.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadApplications(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const submitApplication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!detail) return
    const annualIncome = String(new FormData(event.currentTarget).get('annualIncome') || '')
    if (!annualIncome) return
    setSaving(true)
    setError('')

    try {
      await apiFetch(`/api/applications/${detail.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ annualIncome: Number(annualIncome) }),
      })
      setSubmitOpen(false)
      await loadApplications()
      await openApplication(detail.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to submit application.')
    } finally {
      setSaving(false)
    }
  }

  const formValues = parseFormValues(detail?.formDataJson)

  const selectedProduct = detail ? productById.get(detail.productId) : undefined

  return (
    <>
      <PageHeader
        title="Applications"
        description="Each application is for one product. Open one to see where it stands and what happens next."
        actions={applications.length > 0 && <Button variant="contained" startIcon={<AddRounded />} onClick={() => setCreateOpen(true)} disabled={!products.length}>New application</Button>}
      />

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ minHeight: 240, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
      ) : applications.length === 0 ? (
        <Box sx={{ border: `1px dashed ${rule}`, borderRadius: 3, p: { xs: 3, md: 5 }, maxWidth: 560 }}>
          <Typography variant="h3">You haven't started an application</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>Pick the product you're interested in. You can save it as a draft and finish later.</Typography>
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => setCreateOpen(true)} disabled={!products.length}>Start an application</Button>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px 1fr' }, gap: { xs: 3, md: 5 }, alignItems: 'start' }}>
          <Box component="ul" aria-label="Your applications" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 0.5 }}>
            {applications.map((application) => {
              const product = productById.get(application.productId)
              const selected = selectedId === application.id
              return (
                <li key={application.id}>
                  <ButtonBase
                    onClick={() => openApplication(application.id)}
                    aria-current={selected ? 'true' : undefined}
                    sx={{
                      width: '100%', textAlign: 'left', display: 'block', px: 1.75, py: 1.5, borderRadius: 2,
                      border: '1px solid', borderColor: selected ? rule : 'transparent', backgroundColor: selected ? canvas : 'transparent',
                      '&:hover': { backgroundColor: canvas },
                      '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
                      <Typography sx={{ fontWeight: 650 }}>{product?.name ?? 'Wealth product'}</Typography>
                      <Chip label={displayStatus(application.status)} color={statusColor(application.status)} size="small" />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>Started {new Date(application.createdAtUtc).toLocaleDateString(undefined, { dateStyle: 'medium' })}</Typography>
                  </ButtonBase>
                </li>
              )
            })}
          </Box>

          <Box component="section" aria-live="polite" sx={{ minWidth: 0 }}>
            {detailLoading ? (
              <Box sx={{ minHeight: 240, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
            ) : detail ? (
              <>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2.5 }}>
                  <Box>
                    <Typography component="h2" variant="h2">{selectedProduct?.name ?? 'Application'}</Typography>
                    <Typography color="text.secondary" sx={{ mt: 0.5 }}>Reference WB-{detail.id.slice(0, 8).toUpperCase()}</Typography>
                  </Box>
                  <Chip label={displayStatus(detail.status)} color={statusColor(detail.status)} />
                </Box>

                <StatusOutcome detail={detail} />

                {normalizeStatus(detail.status) === 'Draft' ? (
                  <Box component="form" key={detail.id} onSubmit={updateDraft} sx={{ mb: 4, maxWidth: 560 }}>
                    <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>This is still a draft. Check the details, then send it to us for review.</Typography>
                    <Stack spacing={2}>
                      <TextField name="purpose" label="What is this account for?" defaultValue={formValues.purpose ?? ''} multiline minRows={2} />
                      <TextField name="targetAmount" label="How much do you plan to invest?" type="number" defaultValue={formValues.targetAmount ?? ''} />
                    </Stack>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 2.5, flexWrap: 'wrap' }}>
                      <Button variant="contained" onClick={() => setSubmitOpen(true)} disabled={saving}>Send for review</Button>
                      <Button type="submit" variant="outlined" disabled={saving}>Save draft</Button>
                    </Stack>
                  </Box>
                ) : (
                  <Box component="dl" sx={{ m: 0, mb: 4, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '150px 1fr' }, rowGap: 1, columnGap: 2 }}>
                    <Typography component="dt" color="text.secondary">What it's for</Typography>
                    <Typography component="dd" sx={{ m: 0 }}>{formValues.purpose || 'Not given'}</Typography>
                    <Typography component="dt" color="text.secondary">Planned investment</Typography>
                    <Typography component="dd" sx={{ m: 0 }}>{formValues.targetAmount != null ? formValues.targetAmount.toLocaleString() : 'Not given'}</Typography>
                  </Box>
                )}

                <Typography component="h3" variant="h3" sx={{ mb: 2, pt: 3, borderTop: `1px solid ${rule}` }}>History</Typography>
                <Timeline items={detail.timeline.map((entry, index) => ({
                  key: `${entry.createdAtUtc}-${index}`,
                  title: displayStatus(entry.status),
                  detail: entry.reason ?? undefined,
                  when: formatDateTime(entry.createdAtUtc),
                  tone: normalizeStatus(entry.status) === 'Rejected' ? 'error' as const : undefined,
                }))} />
              </>
            ) : null}
          </Box>
        </Box>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={createApplication}>
          <DialogTitle>Start an application</DialogTitle>
          <DialogContent>
            <Typography color="text.secondary" sx={{ mb: 2 }}>We'll save this as a draft. You can change it before you send it for review.</Typography>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField name="productId" label="Product" select required defaultValue="" slotProps={{ select: { renderValue: (value) => productById.get(String(value))?.name ?? '' } }}>
                {products.map((product) => (
                  <MenuItem key={product.id} value={product.id}>
                    <Box>
                      <Typography sx={{ fontWeight: 600 }}>{product.name}</Typography>
                      <Typography variant="body2" color="text.secondary">{product.minimumIncome > 0 ? `For annual incomes of ${product.minimumIncome.toLocaleString()} or more` : 'No minimum income'}</Typography>
                    </Box>
                  </MenuItem>
                ))}
              </TextField>
              <TextField name="purpose" label="What is this account for?" multiline minRows={3} />
              <TextField name="targetAmount" label="How much do you plan to invest?" type="number" />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog open={submitOpen} onClose={saving ? undefined : () => setSubmitOpen(false)} fullWidth maxWidth="xs">
        <Box component="form" onSubmit={submitApplication}>
          <DialogTitle>Send for review</DialogTitle>
          <DialogContent>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              We check this against the product's minimum income{selectedProduct && selectedProduct.minimumIncome > 0 ? ` of ${selectedProduct.minimumIncome.toLocaleString()}` : ''}. You can't edit the application after sending it.
            </Typography>
            <TextField name="annualIncome" label="Annual income before tax" type="number" required fullWidth autoFocus slotProps={{ htmlInput: { min: 0, step: 1000 } }} />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setSubmitOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Sending…' : 'Send for review'}</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  )
}
