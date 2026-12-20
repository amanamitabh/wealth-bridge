import { Alert, Box, Button, Chip, CircularProgress, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { applicationStatus, documentStatus, documentStatusColor, formatDateTime, humanize } from '../../api/status'
import FilterTabs from '../../components/FilterTabs'
import KycDocumentActions from './KycDocumentActions'
import ReviewLayout from './ReviewLayout'
import { shortId, useApplicationQueue, useDocumentQueue } from './queries'

type Filter = 'ScanPassed' | 'Quarantined' | 'Verified' | 'Rejected' | 'All'
const FILTERS: Filter[] = ['ScanPassed', 'Quarantined', 'Verified', 'Rejected', 'All']
const filterLabel = (f: Filter) => ({ ScanPassed: 'To verify', Quarantined: 'Held by scanner', Verified: 'Verified', Rejected: 'Rejected', All: 'All' })[f]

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
    <ReviewLayout
      title="Documents to verify"
      subtitle="Identity documents that passed the virus scan. Check each one against the application before you verify it."
      actions={<Button variant="outlined" onClick={refresh} disabled={documents.isFetching}>{documents.isFetching ? 'Refreshing…' : 'Refresh'}</Button>}
    >
      <Box sx={{ mb: 2 }}>
        <FilterTabs label="Filter by document status" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: filterLabel(f), count: countFor(f) }))} />
      </Box>

      {message && <Alert severity={message.severity} sx={{ mb: 2 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
      {documents.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(documents.error, 'Unable to load KYC documents.')}</Alert>}

      <Box>
        {documents.isLoading ? (
          <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ py: 4, color: 'text.secondary' }}>{filter === 'ScanPassed' ? 'Nothing waiting. Every scanned document has been checked.' : 'Nothing here. Try another filter.'}</Typography>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Document</TableCell>
                  <TableCell>Application</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Updated</TableCell>
                  <TableCell><Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</Box></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((doc) => {
                  const status = appStatus.get(doc.applicationId)
                  return (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <Typography sx={{ fontWeight: 650 }}>{humanize(doc.documentType)}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{doc.fileName}</Typography>
                      </TableCell>
                      <TableCell>
                        <Link component={RouterLink} to={`/review/applications/${doc.applicationId}`} sx={{ fontWeight: 600 }}>WB-{shortId(doc.applicationId).toUpperCase()}</Link>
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
      </Box>
    </ReviewLayout>
  )
}
