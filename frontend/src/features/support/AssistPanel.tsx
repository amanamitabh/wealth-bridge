import {
  CallRounded, DescriptionRounded, PriorityHighRounded, TrendingDownRounded, TrendingFlatRounded, TrendingUpRounded,
} from '@mui/icons-material'
import { Alert, Box, Button, Chip, CircularProgress, Divider, Stack, Typography } from '@mui/material'
import Panel from '../../components/Panel'
import { rule } from '../../theme'
import type { ReactNode } from 'react'
import type { AssistResult, NextBestAction } from '../../api/support'

type Props = {
  result: AssistResult | undefined
  loading: boolean
  error: string
  stale: boolean
  replyHasText: boolean
  canReply: boolean
  canEscalate: boolean
  onAnalyse: () => void
  onUseDraft: (text: string) => void
  onAction: (action: NextBestAction, reason: string) => void
}

const ACTION_UI: Record<NextBestAction, { label: string; icon: ReactNode; hint: string }> = {
  REQUEST_DOCUMENT: { label: 'Request a document', icon: <DescriptionRounded />, hint: 'Adds a document request to your reply.' },
  ESCALATE_TO_REVIEWER: { label: 'Escalate', icon: <PriorityHighRounded />, hint: 'Opens the escalation dialog.' },
  SCHEDULE_CALLBACK: { label: 'Offer a callback', icon: <CallRounded />, hint: 'Adds a callback offer to your reply.' },
  NO_ACTION: { label: 'No action needed', icon: null, hint: '' },
}

const trendIcon = (trend: AssistResult['sentiment']['trend']) =>
  trend === 'Improving' ? <TrendingUpRounded fontSize="small" /> : trend === 'Worsening' ? <TrendingDownRounded fontSize="small" /> : <TrendingFlatRounded fontSize="small" />

/**
 * AI assistant panel. Human in the loop: nothing here is sent to the customer. The agent copies the draft into
 * the reply box, edits it, and sends it themselves. All AI text is rendered as plain text.
 */
export default function AssistPanel({ result, loading, error, stale, replyHasText, canReply, canEscalate, onAnalyse, onUseDraft, onAction }: Props) {
  return (
    <Panel
      title="Assistant"
      variant="side"
      aside={(
        <Button size="small" variant={result ? 'outlined' : 'contained'} startIcon={loading ? <CircularProgress size={14} color="inherit" /> : undefined} onClick={onAnalyse} disabled={loading}>
          {loading ? 'Reading the thread…' : result ? 'Read it again' : 'Read the thread'}
        </Button>
      )}
    >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Summarises the conversation and drafts a reply. Names, emails and account numbers are masked first. Nothing is sent until you send it.
        </Typography>

        {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
        {stale && result && <Alert severity="info" sx={{ mb: 2 }}>The customer has written since this was generated. Read the thread again to catch up.</Alert>}

        {result && (
          <Stack spacing={2} divider={<Divider flexItem />}>
            <Box>
              <Typography variant="h6" component="h3" sx={{ mb: 0.75 }}>How they feel</Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                <Chip
                  label={`${result.sentiment.overall} (${result.sentiment.score.toFixed(2)})`}
                  color={result.sentiment.overall === 'Negative' ? 'error' : result.sentiment.overall === 'Positive' ? 'success' : 'default'}
                />
                <Chip variant="outlined" icon={trendIcon(result.sentiment.trend)} label={result.sentiment.trend} />
              </Box>
              {result.sentiment.escalate && (
                <Alert severity="error" icon={<PriorityHighRounded />} sx={{ mt: 1.5 }}>Consider escalating. The customer sounds very unhappy or has asked for a complaint or manager.</Alert>
              )}
            </Box>

            <Box>
              <Typography variant="h6" component="h3" sx={{ mb: 0.75 }}>What's going on</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{result.summary}</Typography>
            </Box>

            <Box>
              <Typography variant="h6" component="h3" sx={{ mb: 0.75 }}>Suggested next step</Typography>
              <Stack spacing={1}>
                {result.nextBestActions.map(({ action, reason }) => {
                  const ui = ACTION_UI[action]
                  if (action === 'NO_ACTION')
                    return <Typography key={action} variant="body2" color="text.secondary">{ui.label}: {reason}</Typography>
                  const disabled = action === 'ESCALATE_TO_REVIEWER' ? !canEscalate : !canReply
                  return (
                    <Box key={action}>
                      <Button size="small" variant="outlined" startIcon={ui.icon} disabled={disabled} onClick={() => onAction(action, reason)}>{ui.label}</Button>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{reason}</Typography>
                    </Box>
                  )
                })}
              </Stack>
            </Box>

            <Box>
              <Typography variant="h6" component="h3" sx={{ mb: 0.75 }}>Draft reply</Typography>
              <Box sx={{ p: 1.5, borderRadius: 2, backgroundColor: '#FFFFFF', border: `1px solid ${rule}`, mb: 1 }}>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{result.suggestedReply}</Typography>
              </Box>
              <Button size="small" variant="outlined" disabled={!canReply} onClick={() => onUseDraft(result.suggestedReply)}>
                {replyHasText ? 'Replace my reply with this' : 'Copy into my reply'}
              </Button>
            </Box>

            <Typography variant="caption" color="text.secondary">
              {result.metadata.fallback ? 'The language model was unavailable, so these come from the built-in rules. ' : result.metadata.provider === 'mock' ? 'From the built-in rules. ' : `From ${result.metadata.provider}. `}
              Read {result.analyzedMessageCount} {result.analyzedMessageCount === 1 ? 'message' : 'messages'} and masked {result.metadata.redactionCount} personal {result.metadata.redactionCount === 1 ? 'detail' : 'details'}.
            </Typography>
          </Stack>
        )}
    </Panel>
  )
}
