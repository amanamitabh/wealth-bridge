import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TextField, Typography } from '@mui/material'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import type { ReviewDecision } from '../../api/reviewer'

// Mirrors the backend rule: Rejected and InfoRequired need a reason; the timeline column is varchar(500).
const schema = z
  .object({
    decision: z.enum(['Approved', 'Rejected', 'InfoRequired']),
    reason: z.string().trim().max(500, 'Keep the reason under 500 characters.'),
  })
  .refine((v) => v.decision === 'Approved' || v.reason.length > 0, {
    path: ['reason'],
    message: 'A reason is required when rejecting or requesting more information.',
  })

type FormValues = z.infer<typeof schema>

type Props = {
  open: boolean
  submitting: boolean
  error: string
  /** Warnings shown before deciding, e.g. unverified KYC documents. */
  warnings: string[]
  onClose: () => void
  onSubmit: (decision: ReviewDecision, reason: string | null) => void
}

export default function DecisionDialog({ open, submitting, error, warnings, onClose, onSubmit }: Props) {
  const { control, handleSubmit, reset, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { decision: 'Approved', reason: '' },
  })
  const decision = useWatch({ control, name: 'decision' })

  useEffect(() => {
    if (open) reset({ decision: 'Approved', reason: '' })
  }, [open, reset])

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="sm">
      <Typography component="form" onSubmit={handleSubmit((v) => onSubmit(v.decision, v.reason || null))} noValidate>
        <DialogTitle sx={{ fontWeight: 800 }}>Record decision</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {decision === 'Approved' && warnings.map((w) => <Alert key={w} severity="warning" sx={{ mb: 2 }}>{w}</Alert>)}
          <Controller
            name="decision"
            control={control}
            render={({ field }) => (
              <RadioGroup {...field}>
                <FormControlLabel value="Approved" control={<Radio />} label="Approve" />
                <FormControlLabel value="InfoRequired" control={<Radio />} label="Request more information" />
                <FormControlLabel value="Rejected" control={<Radio color="error" />} label="Reject" />
              </RadioGroup>
            )}
          />
          <Controller
            name="reason"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label={decision === 'Approved' ? 'Note (optional)' : 'Reason (sent to the customer)'}
                multiline
                minRows={3}
                fullWidth
                margin="normal"
                error={!!formState.errors.reason}
                helperText={formState.errors.reason?.message ?? `${field.value.length}/500`}
              />
            )}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting} color="secondary">Cancel</Button>
          <Button type="submit" variant="contained" color={decision === 'Rejected' ? 'error' : 'primary'} disabled={submitting}>
            {submitting ? 'Saving…' : 'Confirm decision'}
          </Button>
        </DialogActions>
      </Typography>
    </Dialog>
  )
}
