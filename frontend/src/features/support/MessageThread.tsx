import { Box, Chip, Stack, Typography } from '@mui/material'
import type { AuthorRole, SentimentLabel } from '../../api/support'
import { formatDateTime } from '../../api/status'

type ThreadMessage = {
  id: string
  authorRole: AuthorRole
  authorUserId?: string
  body: string
  createdAtUtc: string
}

type Props = {
  messages: ThreadMessage[]
  viewer: 'customer' | 'agent'
  currentUserId?: string
  /** Per-message sentiment from the AI assistant, keyed by message id (agent view only). */
  sentiment?: Map<string, { label: SentimentLabel; score: number }>
}

const sentimentColor = (label: SentimentLabel) =>
  label === 'Negative' ? 'error' as const : label === 'Positive' ? 'success' as const : 'default' as const

/** Conversation view. All text is rendered as plain text (no HTML), including anything typed by customers. */
export default function MessageThread({ messages, viewer, currentUserId, sentiment }: Props) {
  const authorName = (message: ThreadMessage) => {
    if (viewer === 'customer') return message.authorRole === 'Customer' ? 'You' : 'WealthBridge Support'
    if (message.authorRole === 'Customer') return 'Customer'
    return message.authorUserId && message.authorUserId === currentUserId ? 'You (agent)' : 'Agent'
  }
  const isOwn = (message: ThreadMessage) => (viewer === 'customer') === (message.authorRole === 'Customer')

  return (
    <Stack spacing={1.5}>
      {messages.map((message) => {
        const own = isOwn(message)
        const mood = sentiment?.get(message.id)
        return (
          <Box key={message.id} sx={{ display: 'flex', justifyContent: own ? 'flex-end' : 'flex-start' }}>
            <Box sx={{
              maxWidth: '85%',
              px: 2,
              py: 1.5,
              borderRadius: 2.5,
              border: '1px solid',
              borderColor: own ? 'rgba(255,90,31,.25)' : '#ECECE8',
              backgroundColor: own ? 'rgba(255,90,31,.06)' : 'white',
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                <Typography variant="body2" sx={{ fontWeight: 800 }}>{authorName(message)}</Typography>
                <Typography variant="caption" color="text.secondary">{formatDateTime(message.createdAtUtc)}</Typography>
                {mood && <Chip size="small" variant="outlined" color={sentimentColor(mood.label)} label={`${mood.label} ${mood.score.toFixed(2)}`} />}
              </Box>
              <Typography sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{message.body}</Typography>
            </Box>
          </Box>
        )
      })}
    </Stack>
  )
}
