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
    if (viewer === 'customer') return message.authorRole === 'Customer' ? 'You' : 'WealthBridge support'
    if (message.authorRole === 'Customer') return 'Customer'
    return message.authorUserId && message.authorUserId === currentUserId ? 'You' : 'Another agent'
  }
  const isOwn = (message: ThreadMessage) => (viewer === 'customer') === (message.authorRole === 'Customer')

  return (
    <Stack spacing={2}>
      {messages.map((message) => {
        const own = isOwn(message)
        const mood = sentiment?.get(message.id)
        return (
          <Box key={message.id} sx={{ display: 'flex', flexDirection: 'column', alignItems: own ? 'flex-end' : 'flex-start' }}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 0.5, px: 0.5 }}>
              <Typography variant="body2" sx={{ fontWeight: 650 }}>{authorName(message)}</Typography>
              <Typography variant="caption">{formatDateTime(message.createdAtUtc)}</Typography>
            </Box>
            <Box sx={{
              maxWidth: { xs: '92%', sm: '78%' },
              px: 2,
              py: 1.5,
              borderRadius: 3,
              ...(own
                ? { backgroundColor: '#252525', color: '#FFFFFF', borderBottomRightRadius: 6 }
                : { backgroundColor: '#F1F0EC', borderBottomLeftRadius: 6 }),
            }}>
              <Typography sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{message.body}</Typography>
            </Box>
            {mood && <Chip size="small" color={sentimentColor(mood.label)} label={`${mood.label} (${mood.score.toFixed(2)})`} sx={{ mt: 0.75 }} />}
          </Box>
        )
      })}
    </Stack>
  )
}
