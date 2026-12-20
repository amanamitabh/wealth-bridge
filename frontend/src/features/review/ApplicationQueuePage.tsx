import { Alert, Box, Button, Chip, CircularProgress, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { applicationStatus, applicationStatusColor, documentStatus, formatDateTime, humanize } from '../../api/status'
import FilterTabs from '../../components/FilterTabs'
import ReviewLayout from './ReviewLayout'
import { shortId, useApplicationQueue, useDocumentQueue, useProductNames } from './queries'

const FILTERS = ['All', 'Submitted', 'KycPending', 'UnderReview', 'InfoRequired'] as const
type Filter = (typeof FILTERS)[number]

export default function ApplicationQueuePage() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('All')
  const queue = useApplicationQueue()
  const documents = useDocumentQueue()
  const productName = useProductNames()

  // Per-application document summary so reviewers can see which cases have KYC waiting.
  const docSummary = useMemo(() => {
    const map = new Map<string, { total: number; awaiting: number }>()
    for (const doc of documents.data ?? []) {
      const status = documentStatus(doc.status)
      if (status === 'Pending') continue // unconfirmed uploads are not reviewable
      const entry = map.get(doc.applicationId) ?? { total: 0, awaiting: 0 }
      entry.total += 1
      if (status === 'ScanPassed') entry.awaiting += 1
      map.set(doc.applicationId, entry)
    }
    return map
  }, [documents.data])

  const rows = (queue.data ?? []).filter((item) => filter === 'All' || applicationStatus(item.status) === filter)
  const countFor = (f: Filter) => (queue.data ?? []).filter((item) => f === 'All' || applicationStatus(item.status) === f).length

  const refresh = () => {
    void queue.refetch()
    void documents.refetch()
  }

  return (
    <ReviewLayout
      title="Applications"
      subtitle="Open applications waiting on compliance. Decided applications drop off this list."
      actions={<Button variant="outlined" onClick={refresh} disabled={queue.isFetching}>{queue.isFetching ? 'Refreshing…' : 'Refresh'}</Button>}
    >
      <Box sx={{ mb: 2 }}>
        <FilterTabs label="Filter by status" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: f === 'All' ? 'All open' : humanize(f), count: countFor(f) }))} />
      </Box>

      {queue.isError && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(queue.error, 'Unable to load the review queue.')}</Alert>}

      <Box>
        {queue.isLoading ? (
          <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ py: 4, color: 'text.secondary' }}>Nothing here. Try another filter.</Typography>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Application</TableCell>
                  <TableCell>Product</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Documents</TableCell>
                  <TableCell>Last updated</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((item) => {
                  const docs = docSummary.get(item.id)
                  return (
                    <TableRow key={item.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/review/applications/${item.id}`)}>
                      <TableCell><Link component={RouterLink} to={`/review/applications/${item.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600 }}>WB-{shortId(item.id).toUpperCase()}</Link></TableCell>
                      <TableCell>{productName(item.productId)}</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>{shortId(item.customerUserId).toUpperCase()}</TableCell>
                      <TableCell><Chip size="small" label={humanize(applicationStatus(item.status))} color={applicationStatusColor(item.status)} /></TableCell>
                      <TableCell>
                        {!docs ? <Typography variant="body2" color="text.secondary">None</Typography> : (
                          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Typography variant="body2">{docs.total}</Typography>
                            {docs.awaiting > 0 && <Chip size="small" color="warning" label={`${docs.awaiting} to verify`} />}
                          </Box>
                        )}
                      </TableCell>
                      <TableCell>{formatDateTime(item.updatedAtUtc)}</TableCell>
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
