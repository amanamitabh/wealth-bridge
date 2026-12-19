import { createTheme } from '@mui/material/styles'

export const blazeOrange = '#FF5A1F'
export const mineShaft = '#252525'

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: blazeOrange,
      dark: '#D94712',
      light: '#FF7A47',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: mineShaft,
    },
    background: {
      default: '#F7F7F5',
      paper: '#FFFFFF',
    },
    text: {
      primary: mineShaft,
      secondary: '#686868',
    },
  },
  shape: {
    borderRadius: 14,
  },
  typography: {
    fontFamily: "Inter, 'Segoe UI', Arial, sans-serif",
    h1: {
      fontFamily: "Manrope, Inter, 'Segoe UI', sans-serif",
      fontWeight: 800,
      letterSpacing: '-0.035em',
    },
    h2: {
      fontFamily: "Manrope, Inter, 'Segoe UI', sans-serif",
      fontWeight: 800,
      letterSpacing: '-0.025em',
    },
    h3: {
      fontFamily: "Manrope, Inter, 'Segoe UI', sans-serif",
      fontWeight: 800,
    },
    button: {
      fontWeight: 700,
      textTransform: 'none',
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          paddingInline: 20,
          minHeight: 44,
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          border: '1px solid #ECECE8',
          boxShadow: '0 18px 50px rgba(37, 37, 37, 0.07)',
        },
      },
    },
  },
})
