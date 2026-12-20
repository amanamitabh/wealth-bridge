import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { canvas, rule } from '../theme'

type Props = {
  title: ReactNode
  aside?: ReactNode
  /** "side" sits in a narrow column on the grey canvas; "main" is part of the page itself. */
  variant?: 'main' | 'side'
  children: ReactNode
}

/** A titled block of a workspace page. Main panels are separated by a rule rather than boxed. */
export default function Panel({ title, aside, variant = 'main', children }: Props) {
  const side = variant === 'side'
  return (
    <Box
      component="section"
      sx={side
        ? { backgroundColor: canvas, border: `1px solid ${rule}`, borderRadius: 3, p: 2.5 }
        : { pt: 3, borderTop: `1px solid ${rule}`, '&:first-of-type': { pt: 0, borderTop: 0 } }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: side ? 1.5 : 2 }}>
        <Typography component="h2" variant={side ? 'h4' : 'h3'}>{title}</Typography>
        {aside}
      </Box>
      {children}
    </Box>
  )
}
