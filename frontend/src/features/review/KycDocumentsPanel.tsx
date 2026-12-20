import { Box, Card, CardContent, Chip, Divider, Stack, Typography } from '@mui/material'
import type { KycQueueItem } from '../../api/reviewer'
import { documentStatus, documentStatusColor, formatDateTime, humanize } from '../../api/status'
import KycDocumentActions from './KycDocumentActions'

type Props = {
  documents: KycQueueItem[]
  applicationStatus: string
  loading: boolean
  onMessage: (severity: 'success' | 'warning' | 'error', message: string) => void
}

export default function KycDocumentsPanel({ documents, applicationStatus, loading, onMessage }: Props) {
  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>KYC documents</Typography>
        {loading ? <Typography color="text.secondary">Loading…</Typography> : documents.length === 0 ? (
          <Typography color="text.secondary">The customer has not uploaded any documents yet.</Typography>
        ) : (
          <Stack divider={<Divider flexItem />} spacing={2}>
            {documents.map((doc) => (
              <Box key={doc.id}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.5 }}>
                  <Typography sx={{ fontWeight: 700 }}>{humanize(doc.documentType)}</Typography>
                  <Chip size="small" label={humanize(documentStatus(doc.status))} color={documentStatusColor(doc.status)} />
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{doc.fileName}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Uploaded {formatDateTime(doc.createdAtUtc)}</Typography>
                <KycDocumentActions document={doc} applicationStatus={applicationStatus} onMessage={onMessage} />
              </Box>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  )
}
