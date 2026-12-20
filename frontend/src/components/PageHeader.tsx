import { ArrowBackRounded } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'

type Props = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
}

/** The one heading block every workspace page starts with. */
export default function PageHeader({ title, description, actions, back }: Props) {
  return (
    <Box component="header" sx={{ mb: { xs: 3, md: 4 } }}>
      {back && (
        <Button component={RouterLink} to={back.to} size="small" startIcon={<ArrowBackRounded fontSize="small" />} sx={{ ml: -1.25, mb: 1.5, color: 'text.secondary' }}>
          {back.label}
        </Button>
      )}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" variant="h1" sx={{ wordBreak: 'break-word' }}>{title}</Typography>
          {description && <Typography component="div" sx={{ color: 'text.secondary', mt: 0.75, maxWidth: '62ch' }}>{description}</Typography>}
        </Box>
        {actions && <Box sx={{ display: 'flex', gap: 1, flexShrink: 0, flexWrap: 'wrap', alignItems: 'center', pt: { sm: 0.5 } }}>{actions}</Box>}
      </Box>
    </Box>
  )
}
