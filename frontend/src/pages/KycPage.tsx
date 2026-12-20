import { InsertDriveFileOutlined, UploadFileRounded } from '@mui/icons-material'
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client'
import PageHeader from '../components/PageHeader'
import { canvas, rule } from '../theme'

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

// What each document state means to the customer.
const DOCUMENT_STATUS: Record<string, string> = {
  Pending: 'Uploading',
  Quarantined: 'Security scan',
  ScanPassed: 'Waiting for review',
  Verified: 'Accepted',
  Rejected: 'Not accepted',
}
const displayStatus = (value: string | number) => {
  const status = normalizeEnum(value, statusNames)
  return DOCUMENT_STATUS[status] ?? status
}

const DOCUMENT_TYPE: Record<string, string> = {
  IdentityDocument: 'Photo ID',
  ProofOfAddress: 'Proof of address',
  IncomeProof: 'Proof of income',
  Other: 'Other document',
}
const displayDocumentType = (value: string | number) => {
  const type = normalizeEnum(value, documentTypeNames)
  return DOCUMENT_TYPE[type] ?? type
}

const APPLICATION_STATUS: Record<string, string> = { Submitted: 'submitted', KycPending: 'checking your ID', InfoRequired: 'action needed' }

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
      setError('That file type isn\'t supported. Upload a PDF, JPEG or PNG.')
      return
    }
    if (selectedFile.size < 1 || selectedFile.size > 10 * 1024 * 1024) {
      setError('That file is empty or larger than 10 MB. Choose a smaller file.')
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
        ? 'Document uploaded. Your application is back with our review team.'
        : 'Document uploaded. We\'ll let you know once it has been checked.')
      setSelectedFile(null)
      await loadDocuments(applicationId)
      await loadApplications()
    } catch (caught) {
      if (initiated) {
        await apiFetch(`/api/applications/${applicationId}/documents/${initiated.id}`, { method: 'DELETE' }).catch(() => undefined)
        await loadDocuments(applicationId)
      }
      if (caught instanceof TypeError) {
        setError('The upload couldn\'t reach our document store. Check your connection and try again.')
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

  if (loading) return <Box sx={{ minHeight: 320, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>

  const fileSize = (bytes: number | null | undefined) => (bytes ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString()} KB` : '')

  return (
    <>
      <PageHeader title="Identity documents" description="We need a photo ID and proof of address for each application. Files are stored privately and only our compliance team can open them." />

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {uploadableApplications.length === 0 ? (
        <Box sx={{ border: `1px dashed ${rule}`, borderRadius: 3, p: { xs: 3, md: 5 }, maxWidth: 560 }}>
          <Typography variant="h3">Nothing to upload yet</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>You can add documents once you've sent an application for review, or when our team asks you for something.</Typography>
          <Button component={RouterLink} to="/applications" variant="outlined">Go to applications</Button>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '340px 1fr' }, gap: { xs: 4, md: 6 }, alignItems: 'start' }}>
          <Box component="section" aria-labelledby="upload-heading" sx={{ backgroundColor: canvas, border: `1px solid ${rule}`, borderRadius: 3, p: 3 }}>
            <Typography id="upload-heading" component="h2" variant="h3" sx={{ mb: 2 }}>Add a document</Typography>
            {selectedIsInfoRequired && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <AlertTitle>Requested by our review team</AlertTitle>
                {infoRequiredReason ?? 'Our review team needs more information.'} Uploading a document sends your application back to them.
              </Alert>
            )}
            <Box component="form" onSubmit={uploadDocument}>
              <Stack spacing={2}>
                <TextField label="Application" select value={applicationId} onChange={(event) => setApplicationId(event.target.value)}>
                    {uploadableApplications.map((application) => {
                      const status = normalizeEnum(application.status, applicationStatusNames)
                      return (
                        <MenuItem key={application.id} value={application.id}>
                          WB-{application.id.slice(0, 8).toUpperCase()} ({APPLICATION_STATUS[status] ?? status})
                        </MenuItem>
                      )
                    })}
                </TextField>
                <TextField label="What is it?" select value={documentType} onChange={(event) => setDocumentType(event.target.value)}>
                  <MenuItem value="IdentityDocument">Photo ID (passport or driving licence)</MenuItem>
                  <MenuItem value="ProofOfAddress">Proof of address</MenuItem>
                  <MenuItem value="IncomeProof">Proof of income</MenuItem>
                  <MenuItem value="Other">Something else</MenuItem>
                </TextField>
                <Box
                  component="label"
                  sx={{
                    position: 'relative', display: 'flex', alignItems: 'center', gap: 1.5, p: 2, borderRadius: 2, cursor: 'pointer', backgroundColor: '#FFFFFF',
                    border: `1.5px dashed ${selectedFile ? '#252525' : '#C9C8C2'}`,
                    '&:hover': { borderColor: '#252525' },
                    '&:focus-within': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                  }}
                >
                  <UploadFileRounded sx={{ color: selectedFile ? 'primary.main' : 'text.secondary' }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedFile ? selectedFile.name : 'Choose a file'}</Typography>
                    <Typography variant="body2" color="text.secondary">{selectedFile ? fileSize(selectedFile.size) : 'PDF, JPEG or PNG, up to 10 MB'}</Typography>
                  </Box>
                  <Box component="input" type="file" accept="application/pdf,image/jpeg,image/png" onChange={handleFile} sx={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' }} />
                </Box>
                <Button type="submit" variant="contained" disabled={uploading || !selectedFile} startIcon={uploading ? <CircularProgress size={16} color="inherit" /> : undefined}>
                  {uploading ? 'Uploading…' : selectedIsInfoRequired ? 'Upload and send back for review' : 'Upload document'}
                </Button>
              </Stack>
            </Box>
          </Box>

          <Box component="section" aria-labelledby="documents-heading">
            <Typography id="documents-heading" component="h2" variant="h3" sx={{ mb: 1 }}>Uploaded for WB-{applicationId.slice(0, 8).toUpperCase()}</Typography>
            {documents.length === 0 ? (
              <Typography color="text.secondary" sx={{ py: 2 }}>Nothing uploaded for this application yet.</Typography>
            ) : (
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {documents.map((document) => (
                  <Box component="li" key={document.id} sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 1.75, alignItems: 'center', py: 2, borderBottom: `1px solid ${rule}` }}>
                    <InsertDriveFileOutlined sx={{ color: 'text.secondary' }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{document.fileName}</Typography>
                      <Typography variant="body2" color="text.secondary">{displayDocumentType(document.documentType)}{document.sizeBytes ? `, ${fileSize(document.sizeBytes)}` : ''}</Typography>
                      {document.rejectionReason && <Typography variant="body2" color="error.main" sx={{ mt: 0.5 }}>{document.rejectionReason}</Typography>}
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip label={displayStatus(document.status)} color={documentStatusColor(document.status)} size="small" />
                      <Button size="small" onClick={() => downloadDocument(document.id)}>View</Button>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </Box>
      )}
    </>
  )
}
