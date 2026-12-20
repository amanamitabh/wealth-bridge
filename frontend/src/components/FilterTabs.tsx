import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material'

type Option<T extends string> = { value: T; label: string; count?: number }

/** Segmented filter for a queue. Counts sit beside the label, quieter than it. */
export default function FilterTabs<T extends string>({ value, options, onChange, label }: { value: T; options: Option<T>[]; onChange: (value: T) => void; label: string }) {
  return (
    <ToggleButtonGroup exclusive size="small" aria-label={label} value={value} onChange={(_, next: T | null) => next && onChange(next)} sx={{ flexWrap: 'wrap' }}>
      {options.map((option) => (
        <ToggleButton key={option.value} value={option.value} sx={{ px: 1.75, gap: 0.75 }}>
          {option.label}
          {option.count !== undefined && <Box component="span" sx={{ opacity: 0.6, fontWeight: 500 }}>{option.count}</Box>}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
