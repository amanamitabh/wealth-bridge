import { RefreshRounded } from '@mui/icons-material'
import { Alert, Box, Button, Card, Chip, CircularProgress, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { applicationStatus, documentStatus, documentStatusColor, formatDateTime, humanize } from '../../api/status'
import KycDocumentActions from './KycDocumentActions'
import ReviewLayout from './ReviewLayout'
import { shortId, useApplicationQueue, useDocumentQueue } from './queries'

type Filter = 'ScanPassed' | 'Quarantined' | 'Verified' | 'Rejected' | 'All'
const FILTERS: Filter[] = ['ScanPassed', 'Quarantined', 'Verified', 'Rejected', 'All']
const filterLabel = (f: Filter) => (f === 'ScanPassed' ? 'Awaiting verification' : humanize(f))

export default function KycQueuePage() {
  const [filter, setFilter] = useState<Filter>('ScanPassed')
  const [message, setMessage] = useState<{ severity: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const documents = useDocumentQueue()
  const applications = useApplicationQueue()

  // The application queue only holds open applications; anything missing has been decided.
  const appStatus = useMemo(() => {
    const map = new Map<string, string>()
    for (const app of applications.data ?? []) map.set(app.id, applicationStatus(app.status))
    return map
  }, [applications.data])

  // Pending = upload never confirmed by the customer; not reviewable.
  const reviewable = (documents.data ?? []).filter((d) => documentStatus(d.status) !== 'Pending')
  const rows = reviewable.filter((d) => filter === 'All' || documentStatus(d.status) === filter)
  const countFor = (f: Filter) => reviewable.filter((d) => f === 'All' || documentStatus(d.status) === f).length

  const refresh = () => {
    void documents.refetch()
    void applications.refetch()
  }

  return (
    <ReviewLayout title="KYC documents" actions={<Button startIcon={<RefreshRounded />} onClick={refresh} disabled={documents.isFetching}>Refresh</Button>}>
      <ToggleButtonGroup exclusive size="small" value={filter} onChange={(_, value: Filter | null) => value && setFilter(value)} sx={{ mb: 2, flexWrap: 'wrap' }}>
        {FILTERS.map((f) => <ToggleButton key={f} value={f} sx={{ textTransform: 'none', px: 2 }}>{filterLabel(f)} ({countFor(f)})</ToggleButton>)}
      </ToggleButtonGroup>

      {message && <Alert severity={message.severity} sx={{ mb: 2 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
      {documents.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(documents.error, 'Unable to load KYC documents.')}</Alert>}

      <Card>
        {documents.isLoading ? (
          <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>No documents in this view.</Typography>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Document</TableCell>
                  <TableCell>Application</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Updated</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((doc) => {
                  const status = appStatus.get(doc.applicationId)
                  return (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700 }}>{humanize(doc.documentType)}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{doc.fileName}</Typography>
                      </TableCell>
                      <TableCell>
                        <Link component={RouterLink} to={`/review/applications/${doc.applicationId}`} sx={{ fontFamily: 'monospace' }}>{shortId(doc.applicationId)}</Link>
                        <Typography variant="body2" color="text.secondary">{status ? humanize(status) : 'Decided'}</Typography>
                      </TableCell>
                      <TableCell><Chip size="small" label={humanize(documentStatus(doc.status))} color={documentStatusColor(doc.status)} /></TableCell>
                      <TableCell>{formatDateTime(doc.updatedAtUtc)}</TableCell>
                      <TableCell>
                        <KycDocumentActions document={doc} applicationStatus={status} onMessage={(severity, text) => setMessage({ severity, text })} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </ReviewLayout>
  )
}
