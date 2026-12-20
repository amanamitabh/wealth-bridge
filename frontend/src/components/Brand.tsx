import { Box } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

/** The WB icon: W and a smaller B riding the orange arch. Served from public/brand. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return <Box component="img" src="/brand/wealthbridge-icon.svg" alt="" aria-hidden="true" sx={{ width: size, height: size, flexShrink: 0, display: 'block' }} />
}

/** Wordmark: the letters of "Bridge" ride over an orange arch. Use the reversed artwork on dark backgrounds. */
export default function Brand({ to = '/', height = 30, reversed = false }: { to?: string; height?: number; reversed?: boolean }) {
  const src = reversed ? '/brand/wealthbridge-logo-reversed.svg' : '/brand/wealthbridge-logo.svg'
  return (
    <Box component={RouterLink} to={to} aria-label="WealthBridge home" sx={{ display: 'inline-flex', alignItems: 'center', borderRadius: 1, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 3 } }}>
      <Box component="img" src={src} alt="WealthBridge" sx={{ height, width: 'auto', display: 'block' }} />
    </Box>
  )
}
