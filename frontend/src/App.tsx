import { AccountBalanceRounded, MenuRounded } from '@mui/icons-material'
import { AppBar, Box, Button, Container, IconButton, Toolbar, Typography, useMediaQuery, useTheme } from '@mui/material'
import { Link as RouterLink, Route, Routes } from 'react-router-dom'
import LandingPage from './pages/LandingPage'
import PlaceholderPage from './pages/PlaceholderPage'
import './App.css'

function Brand() {
  return (
    <Box component={RouterLink} to="/" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: 'inherit', textDecoration: 'none' }}>
      <Box sx={{ width: 38, height: 38, borderRadius: 2.5, display: 'grid', placeItems: 'center', background: 'primary.main', color: 'white' }}>
        <AccountBalanceRounded fontSize="small" />
      </Box>
      <Typography sx={{ fontWeight: 900, letterSpacing: '-0.02em', fontSize: '1.12rem' }}>
        WealthBridge
      </Typography>
    </Box>
  )
}

function Header() {
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))

  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: '1px solid #ECECE8', backgroundColor: 'rgba(255,255,255,.96)', backdropFilter: 'blur(12px)' }}>
      <Toolbar disableGutters>
        <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 72 }}>
          <Brand />
          {isMobile ? (
            <IconButton aria-label="Open navigation"><MenuRounded /></IconButton>
          ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Button component={RouterLink} to="/login" color="secondary">Sign in</Button>
              <Button component={RouterLink} to="/register" variant="contained">Open account</Button>
            </Box>
          )}
        </Container>
      </Toolbar>
    </AppBar>
  )
}

function Footer() {
  return (
    <Box component="footer" sx={{ borderTop: '1px solid #ECECE8', background: 'white', py: 4 }}>
      <Container maxWidth="lg" sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2 }}>
        <Brand />
        <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>Secure wealth onboarding portal</Typography>
      </Container>
    </Box>
  )
}

export default function App() {
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header />
      <Box component="main" sx={{ flex: 1 }}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<PlaceholderPage title="Welcome back" description="Customer and staff sign-in will be connected to the secure Identity API in the next phase." />} />
          <Route path="/register" element={<PlaceholderPage title="Create your account" description="The registration and profile workflow is next in the implementation plan." />} />
          <Route path="*" element={<PlaceholderPage title="Page not found" description="This destination does not exist in the current WealthBridge workflow." />} />
        </Routes>
      </Box>
      <Footer />
    </Box>
  )
}
