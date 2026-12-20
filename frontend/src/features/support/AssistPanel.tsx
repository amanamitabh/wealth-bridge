import {
  AutoAwesomeRounded, CallRounded, ContentPasteGoRounded, DescriptionRounded, PriorityHighRounded, TrendingDownRounded,
  TrendingFlatRounded, TrendingUpRounded,
} from '@mui/icons-material'
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider, Stack, Typography } from '@mui/material'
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
  ESCALATE_TO_REVIEWER: { label: 'Escalate to reviewer', icon: <PriorityHighRounded />, hint: 'Opens the escalation dialog.' },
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
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>AI assistant</Typography>
          <Button size="small" variant={result ? 'outlined' : 'contained'} startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeRounded />} onClick={onAnalyse} disabled={loading}>
            {loading ? 'Analysing…' : result ? 'Re-run' : 'Analyse ticket'}
          </Button>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Suggestions only. Personal data is masked before analysis; review everything before replying.
        </Typography>

        {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
        {stale && result && <Alert severity="info" sx={{ mb: 2 }}>New messages arrived after this analysis. Re-run it for up-to-date suggestions.</Alert>}

        {result && (
          <Stack spacing={2} divider={<Divider flexItem />}>
            <Box>
              <Typography variant="overline" color="text.secondary">Sentiment</Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                <Chip
                  label={`${result.sentiment.overall} (${result.sentiment.score.toFixed(2)})`}
                  color={result.sentiment.overall === 'Negative' ? 'error' : result.sentiment.overall === 'Positive' ? 'success' : 'default'}
                />
                <Chip variant="outlined" icon={trendIcon(result.sentiment.trend)} label={result.sentiment.trend} />
              </Box>
              {result.sentiment.escalate && (
                <Alert severity="error" icon={<PriorityHighRounded />} sx={{ mt: 1.5 }}>Escalation recommended: the customer appears very unhappy or used escalation language.</Alert>
              )}
            </Box>

            <Box>
              <Typography variant="overline" color="text.secondary">Summary</Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{result.summary}</Typography>
            </Box>

            <Box>
              <Typography variant="overline" color="text.secondary">Suggested next actions</Typography>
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
              <Typography variant="overline" color="text.secondary">Suggested reply (draft)</Typography>
              <Box sx={{ p: 1.5, borderRadius: 2, backgroundColor: '#F7F7F5', border: '1px dashed #D9D9D5', mb: 1 }}>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{result.suggestedReply}</Typography>
              </Box>
              <Button size="small" startIcon={<ContentPasteGoRounded />} disabled={!canReply} onClick={() => onUseDraft(result.suggestedReply)}>
                {replyHasText ? 'Replace my reply with this draft' : 'Use as reply draft'}
              </Button>
            </Box>

            <Typography variant="caption" color="text.secondary">
              {result.metadata.provider === 'mock' ? 'Generated by the offline rules engine' : `Generated by ${result.metadata.provider}`}
              {result.metadata.fallback ? ' (fallback: the model was unavailable)' : ''} · {result.metadata.redactionCount} item(s) masked · {result.analyzedMessageCount} message(s) analysed
            </Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  )
}
