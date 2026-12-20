import { alpha, createTheme } from '@mui/material/styles'

// Palette: unchanged brand colours, plus the neutrals and muted status hues the UI is built from.
export const blazeOrange = '#FF5A1F'
export const mineShaft = '#252525'
export const canvas = '#F7F7F5'
export const rule = '#E6E5E0'
export const muted = '#686868'

const fontFamily = "'Schibsted Grotesk', 'Segoe UI', system-ui, sans-serif"

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: blazeOrange, dark: '#D94712', light: '#FF7A47', contrastText: '#FFFFFF' },
    secondary: { main: mineShaft, contrastText: '#FFFFFF' },
    success: { main: '#2E7350' },
    warning: { main: '#A35F00' },
    error: { main: '#B3261E' },
    info: { main: '#35608C' },
    background: { default: canvas, paper: '#FFFFFF' },
    text: { primary: mineShaft, secondary: muted },
    divider: rule,
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily,
    fontSize: 14,
    // A restrained scale (roughly 1.25): headings get weight and tight tracking, not size alone.
    h1: { fontWeight: 700, fontSize: '2rem', lineHeight: 1.15, letterSpacing: '-0.025em' },
    h2: { fontWeight: 700, fontSize: '1.5rem', lineHeight: 1.2, letterSpacing: '-0.02em' },
    h3: { fontWeight: 650, fontSize: '1.2rem', lineHeight: 1.3, letterSpacing: '-0.015em' },
    h4: { fontWeight: 650, fontSize: '1.05rem', lineHeight: 1.35, letterSpacing: '-0.01em' },
    h5: { fontWeight: 650, fontSize: '1rem', lineHeight: 1.4 },
    h6: { fontWeight: 650, fontSize: '0.95rem', lineHeight: 1.4 },
    subtitle1: { fontWeight: 600 },
    body1: { fontSize: '0.95rem', lineHeight: 1.55 },
    body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    caption: { fontSize: '0.78rem', lineHeight: 1.4, color: muted },
    overline: { textTransform: 'none', letterSpacing: 0, fontSize: '0.8rem', fontWeight: 600, lineHeight: 1.4, color: muted },
    button: { fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        a: { color: mineShaft, textUnderlineOffset: '0.2em', textDecorationColor: alpha(mineShaft, 0.35) },
        'a:hover': { textDecorationColor: blazeOrange },
      },
    },
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 7,
          paddingInline: 12,
          paddingBlock: 5,
          minHeight: 32,
          fontSize: '0.85rem',
          lineHeight: 1.2,
          letterSpacing: '-0.005em',
          transition: 'background-color 140ms ease, border-color 140ms ease, color 140ms ease, box-shadow 140ms ease, transform 80ms ease',
          '&:active:not(.Mui-disabled)': { transform: 'translateY(0.5px)' },
          '&.Mui-focusVisible': { outline: `2px solid ${blazeOrange}`, outlineOffset: 2 },
        },
        startIcon: { marginRight: 5, marginLeft: -2, '& > *:nth-of-type(1)': { fontSize: 16 } },
        endIcon: { marginLeft: 5, marginRight: -2, '& > *:nth-of-type(1)': { fontSize: 16 } },
        sizeLarge: { minHeight: 40, paddingInline: 18, fontSize: '0.92rem', borderRadius: 8 },
        sizeSmall: { minHeight: 28, paddingInline: 9, paddingBlock: 3, fontSize: '0.8rem', borderRadius: 6 },
        // Filled buttons: a faint top highlight and a hairline shadow give them an edge instead of a flat block.
        contained: {
          boxShadow: `inset 0 1px 0 ${alpha('#FFFFFF', 0.18)}, 0 1px 1px ${alpha(mineShaft, 0.12)}`,
          '&:hover': { boxShadow: `inset 0 1px 0 ${alpha('#FFFFFF', 0.18)}, 0 2px 4px ${alpha(mineShaft, 0.14)}` },
          '&.Mui-disabled': { boxShadow: 'none', color: '#FFFFFF' },
        },
        outlined: {
          backgroundColor: '#FFFFFF',
          borderColor: '#DAD9D3',
          color: mineShaft,
          boxShadow: `0 1px 1px ${alpha(mineShaft, 0.05)}`,
          '&:hover': { borderColor: '#BDBCB5', backgroundColor: '#FBFBFA' },
        },
        text: { color: mineShaft, paddingInline: 8, '&:hover': { backgroundColor: alpha(mineShaft, 0.05) } },
      },
      // Orange is kept for filled primary actions; text and outlined buttons stay ink so each screen has one loud control.
      variants: [
        { props: { variant: 'text', color: 'primary' }, style: { color: mineShaft } },
        { props: { variant: 'outlined', color: 'primary' }, style: { color: mineShaft } },
        { props: { variant: 'contained', color: 'primary' }, style: { '&:hover': { backgroundColor: '#F04E14' }, '&.Mui-disabled': { backgroundColor: alpha(blazeOrange, 0.45) } } },
        { props: { variant: 'contained', color: 'secondary' }, style: { '&:hover': { backgroundColor: '#3A3A3A' }, '&.Mui-disabled': { backgroundColor: alpha(mineShaft, 0.35) } } },
        { props: { variant: 'outlined', color: 'error' }, style: { borderColor: alpha('#B3261E', 0.35), color: '#B3261E', '&:hover': { borderColor: '#B3261E', backgroundColor: alpha('#B3261E', 0.04) } } },
        { props: { variant: 'text', color: 'error' }, style: { color: '#B3261E', '&:hover': { backgroundColor: alpha('#B3261E', 0.06) } } },
      ],
    },
    MuiIconButton: {
      styleOverrides: { root: { '&.Mui-focusVisible': { outline: `2px solid ${blazeOrange}`, outlineOffset: 2 } } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderColor: rule, borderRadius: 12 } },
    },
    MuiCardContent: { styleOverrides: { root: { padding: 20, '&:last-child': { paddingBottom: 20 } } } },
    MuiChip: {
      styleOverrides: {
        // Status tags, not pills: tinted background, dark text in the status hue.
        root: ({ ownerState, theme }) => {
          const color = ownerState.color && ownerState.color !== 'default' ? theme.palette[ownerState.color] : null
          if (ownerState.variant === 'outlined') return { borderRadius: 6, fontWeight: 600, height: 26, borderColor: rule, color: color ? color.main : mineShaft }
          return {
            borderRadius: 6,
            fontWeight: 600,
            height: 26,
            backgroundColor: color ? alpha(color.main, 0.1) : '#EFEEEA',
            color: color ? (ownerState.color === 'primary' ? '#B23A0C' : color.main) : mineShaft,
            '& .MuiChip-icon': { color: 'inherit' },
          }
        },
        sizeSmall: { height: 22, fontSize: '0.75rem' },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: rule },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#C9C8C2' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: mineShaft, borderWidth: 1.5 },
        },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { '&.Mui-focused': { color: mineShaft } } } },
    MuiAlert: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: { borderRadius: 8, alignItems: 'flex-start', backgroundColor: '#FFFFFF' },
        message: { paddingTop: 9, flex: 1 },
        icon: { paddingTop: 9 },
        // Actions sit inside the message (see AlertActions), never in the cramped right-hand slot.
        action: { paddingTop: 4, marginRight: 0, alignItems: 'flex-start' },
      },
    },
    MuiDialogActions: {
      // One rhythm for every dialog: primary action last, on the right, with the same breathing room.
      styleOverrides: { root: { padding: '8px 24px 20px', gap: 8, '& > :not(style) ~ :not(style)': { marginLeft: 0 } } },
    },
    MuiTableCell: {
      styleOverrides: {
        // Tabular figures only where numbers line up in columns; in prose this font widens punctuation.
        root: { borderColor: rule, paddingTop: 12, paddingBottom: 12, fontVariantNumeric: 'tabular-nums' },
        head: { fontWeight: 600, color: muted, fontSize: '0.8rem', backgroundColor: '#FFFFFF' },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: { '&.MuiTableRow-hover:hover': { backgroundColor: canvas }, '&:last-child td': { borderBottom: 0 } },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          color: muted,
          borderColor: rule,
          paddingInline: 14,
          '&.Mui-selected': { backgroundColor: mineShaft, color: '#FFFFFF', '&:hover': { backgroundColor: '#3A3A3A' } },
        },
      },
    },
    MuiTabs: { styleOverrides: { indicator: { backgroundColor: blazeOrange, height: 2 } } },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, minHeight: 44, paddingInline: 4, marginRight: 20, minWidth: 0, '&.Mui-selected': { color: mineShaft } },
      },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 14, boxShadow: '0 24px 60px rgba(37,37,37,.18)' } },
    },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 700, fontSize: '1.15rem', paddingTop: 22 } } },
    MuiDivider: { styleOverrides: { root: { borderColor: rule } } },
    MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: mineShaft, fontSize: '0.78rem' } } },
  },
})
