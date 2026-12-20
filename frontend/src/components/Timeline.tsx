import { CheckRounded, PriorityHighRounded } from '@mui/icons-material'
import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { blazeOrange, rule } from '../theme'

export type TimelineItem = { key: string; title: string; detail?: ReactNode; when?: string; tone?: 'error' }

/** A real sequence of events, oldest first. The last entry is where things stand now. */
export default function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {items.map((item, index) => {
        const last = index === items.length - 1
        const error = item.tone === 'error'
        return (
          <Box component="li" key={item.key} sx={{ display: 'grid', gridTemplateColumns: '20px 1fr', columnGap: 1.75 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Box aria-hidden="true" sx={{
                width: 20, height: 20, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0, color: '#FFFFFF',
                backgroundColor: error ? 'error.main' : last ? blazeOrange : '#252525',
              }}>
                {error ? <PriorityHighRounded sx={{ fontSize: 13 }} /> : last ? <Box sx={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#FFFFFF' }} /> : <CheckRounded sx={{ fontSize: 13 }} />}
              </Box>
              {!last && <Box sx={{ width: 1.5, flex: 1, minHeight: 16, my: 0.5, backgroundColor: rule }} />}
            </Box>
            <Box sx={{ pb: last ? 0 : 2.25 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                <Typography sx={{ fontWeight: 650 }}>{item.title}</Typography>
                {item.when && <Typography variant="body2" color="text.secondary">{item.when}</Typography>}
              </Box>
              {item.detail && <Typography variant="body2" component="div" sx={{ mt: 0.25, color: error ? 'error.main' : 'text.secondary' }}>{item.detail}</Typography>}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}
