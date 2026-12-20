import { CloudUploadRounded, DownloadRounded, RefreshRounded } from '@mui/icons-material'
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
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client'

type ApplicationSummary = {
  id: string
  productId: string
  status: string | number
  createdAtUtc: string
}

type ApplicationDetail = ApplicationSummary & {
  timeline: Array<{ status: string | number; reason: string | null; createdAtUtc: string }>
}

type DocumentItem = {
  id: string
  documentType: string | number
  fileName: string
  contentType: string
  sizeBytes: number | null
  status: string | number
  rejectionReason: string | null
  createdAtUtc: string
  updatedAtUtc: string
}

type UploadResponse = {
  id: string
  status: string | number
  uploadUrl: string
  uploadMethod: string
  uploadExpiresInSeconds: number
}

const statusNames = ['Pending', 'Quarantined', 'ScanPassed', 'Verified', 'Rejected'] as const
const documentTypeNames = ['IdentityDocument', 'ProofOfAddress', 'IncomeProof', 'Other'] as const
const applicationStatusNames = ['Draft', 'Submitted', 'KycPending', 'UnderReview', 'InfoRequired', 'Approved', 'Rejected'] as const

const normalizeEnum = (value: string | number, names: readonly string[]) => {
  if (typeof value === 'number') return names[value] ?? 'Unknown'
  const numeric = Number(value)
  if (value !== '' && Number.isInteger(numeric) && numeric >= 0 && numeric < names.length) return names[numeric]
  return value
}

const displayStatus = (value: string | number) =>
  normalizeEnum(value, statusNames).replace(/([A-Z])/g, ' $1').trim()

const displayDocumentType = (value: string | number) =>
  normalizeEnum(value, documentTypeNames).replace(/([A-Z])/g, ' $1').trim()

// InfoRequired is listed first: those applications are blocked until the customer resubmits.
const UPLOADABLE_STATUSES = ['InfoRequired', 'Submitted', 'KycPending'] as const

const applicationStatusOf = (application: ApplicationSummary) => normalizeEnum(application.status, applicationStatusNames)
const isUploadable = (application: ApplicationSummary) =>
  (UPLOADABLE_STATUSES as readonly string[]).includes(applicationStatusOf(application))
const uploadPriority = (application: ApplicationSummary) =>
  (UPLOADABLE_STATUSES as readonly string[]).indexOf(applicationStatusOf(application))

const documentStatusColor = (value: string | number) => {
  const status = normalizeEnum(value, statusNames)
  if (status === 'Verified') return 'success' as const
  if (status === 'Rejected') return 'error' as const
  if (status === 'ScanPassed' || status === 'Quarantined') return 'warning' as const
  return 'default' as const
}

export default function KycPage() {
  const [searchParams] = useSearchParams()
  const requestedApplicationId = searchParams.get('application')
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [applicationId, setApplicationId] = useState('')
  const [fetchedReason, setFetchedReason] = useState<{ applicationId: string; reason: string | null } | null>(null)
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [documentType, setDocumentType] = useState('IdentityDocument')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const uploadableApplications = useMemo(
    () => applications.filter(isUploadable).sort((a, b) => uploadPriority(a) - uploadPriority(b)),
    [applications],
  )
  const selectedApplication = uploadableApplications.find((application) => application.id === applicationId)
  const selectedIsInfoRequired = !!selectedApplication && applicationStatusOf(selectedApplication) === 'InfoRequired'
  // Only trust a reason that was fetched for the currently selected application.
  const infoRequiredReason = selectedIsInfoRequired && fetchedReason?.applicationId === applicationId ? fetchedReason.reason : null

  const loadApplications = async () => {
    setLoading(true)
    setError('')
    try {
      const items = await apiFetch<ApplicationSummary[]>('/api/applications')
      setApplications(items)
      if (!applicationId && items.length) {
        const uploadable = items.filter(isUploadable).sort((a, b) => uploadPriority(a) - uploadPriority(b))
        // Honour a deep link (?application=<id>) from the applications page, otherwise pick the most urgent one.
        const preferred = uploadable.find((item) => item.id === requestedApplicationId) ?? uploadable[0]
        if (preferred) setApplicationId(preferred.id)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load applications.')
    } finally {
      setLoading(false)
    }
  }

  const loadDocuments = async (id: string) => {
    if (!id) {
      setDocuments([])
      return
    }
    setError('')
    try {
      setDocuments(await apiFetch<DocumentItem[]>(`/api/applications/${id}/documents`))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load KYC documents.')
    }
  }

  useEffect(() => {
    loadApplications()
  }, [])

  useEffect(() => {
    loadDocuments(applicationId)
  }, [applicationId])

  // Show the reviewer's reason so the customer knows what to provide.
  useEffect(() => {
    if (!applicationId || !selectedIsInfoRequired) return
    let cancelled = false
    apiFetch<ApplicationDetail>(`/api/applications/${applicationId}`)
      .then((detail) => {
        const latest = [...detail.timeline].reverse().find((entry) => normalizeEnum(entry.status, applicationStatusNames) === 'InfoRequired')
        if (!cancelled) setFetchedReason({ applicationId, reason: latest?.reason ?? null })
      })
      .catch(() => { if (!cancelled) setFetchedReason({ applicationId, reason: null }) })
    return () => { cancelled = true }
  }, [applicationId, selectedIsInfoRequired])

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(event.target.files?.[0] ?? null)
    setError('')
    setSuccess('')
  }

  const uploadDocument = async (event: FormEvent) => {
    event.preventDefault()
    if (!applicationId) {
      setError('Select an application that is accepting documents.')
      return
    }
    if (!selectedFile) {
      setError('Choose a PDF, JPEG, or PNG document.')
      return
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png']
    if (!allowedTypes.includes(selectedFile.type)) {
      setError('Only PDF, JPEG, and PNG files are allowed.')
      return
    }
    if (selectedFile.size < 1 || selectedFile.size > 10 * 1024 * 1024) {
      setError('The file must be greater than zero and no larger than 10 MB.')
      return
    }

    setUploading(true)
    setError('')
    setSuccess('')

    let initiated: UploadResponse | null = null

    try {
      initiated = await apiFetch<UploadResponse>(`/api/applications/${applicationId}/documents/upload`, {
        method: 'POST',
        body: JSON.stringify({
          documentType,
          fileName: selectedFile.name,
          contentType: selectedFile.type,
          sizeBytes: selectedFile.size,
        }),
      })

      const upload = await fetch(initiated.uploadUrl, {
        method: initiated.uploadMethod || 'PUT',
        mode: 'cors',
        headers: {
          'Content-Type': selectedFile.type,
          'x-amz-server-side-encryption': 'AES256',
        },
        body: selectedFile,
      })
      if (!upload.ok) {
        const responseText = await upload.text().catch(() => '')
        throw new Error(`Secure upload failed with status ${upload.status}.${responseText ? ` ${responseText.slice(0, 300)}` : ''}`)
      }

      const wasResubmission = selectedIsInfoRequired
      await apiFetch(`/api/applications/${applicationId}/documents/${initiated.id}/confirm`, { method: 'POST' })
      setSuccess(wasResubmission
        ? 'Document uploaded. Your application has been sent back to our review team.'
        : 'Document uploaded and security confirmation completed.')
      setSelectedFile(null)
      await loadDocuments(applicationId)
      await loadApplications()
    } catch (caught) {
      if (initiated) {
        await apiFetch(`/api/applications/${applicationId}/documents/${initiated.id}`, { method: 'DELETE' }).catch(() => undefined)
        await loadDocuments(applicationId)
      }
      if (caught instanceof TypeError) {
        setError('Secure upload could not reach S3. Check the browser network/CORS configuration and confirm you are using localhost:5173.')
      } else {
        setError(caught instanceof Error ? caught.message : 'Document upload failed.')
      }
    } finally {
      setUploading(false)
    }
  }

  const downloadDocument = async (documentId: string) => {
    setError('')
    try {
      const result = await apiFetch<{ downloadUrl: string }>(`/api/applications/${applicationId}/documents/${documentId}/download`)
      window.open(result.downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to open the document.')
    }
  }

  if (loading) return <Box sx={{ minHeight: 520, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, flexDirection: { xs: 'column', sm: 'row' }, gap: 2, mb: 4 }}>
        <Box>
          <Typography component="h1" variant="h3" sx={{ fontWeight: 800, mb: 0.5 }}>KYC documents</Typography>
          <Typography sx={{ color: 'text.secondary' }}>Upload identity and supporting documents securely.</Typography>
        </Box>
        <Button startIcon={<RefreshRounded />} variant="outlined" onClick={async () => { await loadApplications(); await loadDocuments(applicationId) }}>Refresh</Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 3 }}>{success}</Alert>}

      {uploadableApplications.length === 0 ? (
        <Card><CardContent sx={{ p: 4 }}><Typography variant="h6" sx={{ fontWeight: 800 }}>No application is ready for document upload</Typography><Typography sx={{ color: 'text.secondary', mt: 1 }}>Documents can be uploaded once an application is submitted, or when our review team asks for more information.</Typography></CardContent></Card>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(260px, .65fr) minmax(420px, 1.35fr)' }, gap: 3 }}>
          <Card sx={{ alignSelf: 'start' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>Upload document</Typography>
              {selectedIsInfoRequired && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  <AlertTitle>More information needed</AlertTitle>
                  {infoRequiredReason ?? 'Our review team needs more information.'} Uploading a new document sends your application back for review.
                </Alert>
              )}
              <Box component="form" onSubmit={uploadDocument}>
                <Stack spacing={2}>
                  <TextField label="Application" select value={applicationId} onChange={(event) => setApplicationId(event.target.value)}>
                    {uploadableApplications.map((application) => (
                      <MenuItem key={application.id} value={application.id}>
                        {application.id.slice(0, 8).toUpperCase()} · {normalizeEnum(application.status, applicationStatusNames).replace(/([A-Z])/g, ' $1').trim()}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField label="Document type" select value={documentType} onChange={(event) => setDocumentType(event.target.value)}>
                    <MenuItem value="IdentityDocument">Identity document</MenuItem>
                    <MenuItem value="ProofOfAddress">Proof of address</MenuItem>
                    <MenuItem value="IncomeProof">Income proof</MenuItem>
                    <MenuItem value="Other">Other</MenuItem>
                  </TextField>
                  <Button component="label" variant="outlined" startIcon={<CloudUploadRounded />} sx={{ minHeight: 56 }}>
                    {selectedFile ? selectedFile.name : 'Choose PDF, JPEG, or PNG'}
                    <input type="file" hidden accept="application/pdf,image/jpeg,image/png" onChange={handleFile} />
                  </Button>
                  <Typography sx={{ color: 'text.secondary', fontSize: '0.82rem' }}>Maximum file size: 10 MB</Typography>
                  <Button type="submit" variant="contained" disabled={uploading || !selectedFile} startIcon={uploading ? <CircularProgress size={18} color="inherit" /> : <CloudUploadRounded />}>
                    {uploading ? 'Uploading…' : selectedIsInfoRequired ? 'Upload and resubmit' : 'Upload securely'}
                  </Button>
                </Stack>
              </Box>
            </CardContent>
          </Card>

          <Card sx={{ minHeight: 360 }}>
            <CardContent sx={{ p: { xs: 3, md: 4 } }}>
              <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>Uploaded documents</Typography>
              {documents.length === 0 ? (
                <Typography sx={{ color: 'text.secondary' }}>No documents have been uploaded for this application.</Typography>
              ) : (
                <Stack spacing={1.5}>
                  {documents.map((document) => (
                    <Card key={document.id} variant="outlined">
                      <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, flexDirection: { xs: 'column', sm: 'row' }, gap: 2 }}>
                        <Box>
                          <Typography sx={{ fontWeight: 800 }}>{document.fileName}</Typography>
                          <Typography sx={{ color: 'text.secondary', mt: 0.5 }}>{displayDocumentType(document.documentType)} · {document.sizeBytes ? `${Math.max(1, Math.round(document.sizeBytes / 1024))} KB` : 'Size pending'}</Typography>
                          {document.rejectionReason && <Typography sx={{ color: 'error.main', mt: 0.75 }}>{document.rejectionReason}</Typography>}
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip label={displayStatus(document.status)} color={documentStatusColor(document.status)} size="small" />
                          <Button size="small" startIcon={<DownloadRounded />} onClick={() => downloadDocument(document.id)}>Open</Button>
                        </Box>
                      </CardContent>
                    </Card>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Box>
      )}
    </Container>
  )
}
