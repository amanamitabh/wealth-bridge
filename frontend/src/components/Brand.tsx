import { Box, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

/** Wordmark: a bridge arc over a baseline, drawn rather than borrowed from an icon set. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 32 32" aria-hidden="true" sx={{ width: size, height: size, flexShrink: 0 }}>
      <rect width="32" height="32" rx="8" fill="#252525" />
      <path d="M7 21.5c2.6-6.4 15.4-6.4 18 0" fill="none" stroke="#FF5A1F" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M7 24.5h18" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </Box>
  )
}

export default function Brand({ to = '/' }: { to?: string }) {
  return (
    <Box component={RouterLink} to={to} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.1, color: 'text.primary', textDecoration: 'none', borderRadius: 1, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 3 } }}>
      <BrandMark />
      <Typography component="span" sx={{ fontWeight: 700, fontSize: '1.05rem', letterSpacing: '-0.02em' }}>WealthBridge</Typography>
    </Box>
  )
}
