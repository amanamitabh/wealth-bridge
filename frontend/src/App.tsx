import { AccountBalanceRounded, MenuRounded } from '@mui/icons-material'
import type { ReactNode } from 'react'
import { AppBar, Box, Button, CircularProgress, Container, IconButton, Toolbar, Typography, useMediaQuery, useTheme } from '@mui/material'
import { Link as RouterLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { hasAnyRole, homePathFor, type Role } from './auth/roles'
import { LoginPage, RegisterPage } from './pages/AuthPage'
import ApplicationsPage from './pages/ApplicationsPage'
import DashboardPage from './pages/DashboardPage'
import KycPage from './pages/KycPage'
import LandingPage from './pages/LandingPage'
import PlaceholderPage from './pages/PlaceholderPage'
import ApplicationQueuePage from './features/review/ApplicationQueuePage'
import ApplicationReviewPage from './features/review/ApplicationReviewPage'
import KycQueuePage from './features/review/KycQueuePage'
import AgentQueuePage from './features/support/AgentQueuePage'
import AgentTicketPage from './features/support/AgentTicketPage'
import CustomerSupportPage from './features/support/CustomerSupportPage'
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
  const { user } = useAuth()

  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: '1px solid #ECECE8', backgroundColor: 'rgba(255,255,255,.96)', backdropFilter: 'blur(12px)' }}>
      <Toolbar disableGutters>
        <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 72 }}>
          <Brand />
          {isMobile ? (
            <IconButton component={RouterLink} to={homePathFor(user)} aria-label="Open account"><MenuRounded /></IconButton>
          ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {user ? (
                <Button component={RouterLink} to={homePathFor(user)} variant="contained">{hasAnyRole(user, ['Reviewer']) ? 'Review workspace' : hasAnyRole(user, ['Agent']) ? 'Agent workspace' : 'Dashboard'}</Button>
              ) : (
                <>
                  <Button component={RouterLink} to="/login" color="secondary">Sign in</Button>
                  <Button component={RouterLink} to="/register" variant="contained">Open account</Button>
                </>
              )}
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

function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: readonly Role[] }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <Box sx={{ minHeight: 520, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
  if (!user) return <Navigate to="/login" replace />
  // Signed in but wrong role: send them to their own workspace instead of a page that will 403.
  if (roles && !hasAnyRole(user, roles)) return <Navigate to={homePathFor(user)} replace />
  return <>{children}</>
}

const CUSTOMER: readonly Role[] = ['Customer']
const REVIEWER: readonly Role[] = ['Reviewer']
const AGENT: readonly Role[] = ['Agent']

export default function App() {
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header />
      <Box component="main" sx={{ flex: 1 }}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<ProtectedRoute roles={CUSTOMER}><DashboardPage /></ProtectedRoute>} />
          <Route path="/applications" element={<ProtectedRoute roles={CUSTOMER}><ApplicationsPage /></ProtectedRoute>} />
          <Route path="/kyc" element={<ProtectedRoute roles={CUSTOMER}><KycPage /></ProtectedRoute>} />
          <Route path="/support" element={<ProtectedRoute roles={CUSTOMER}><CustomerSupportPage /></ProtectedRoute>} />
          <Route path="/agent" element={<ProtectedRoute roles={AGENT}><AgentQueuePage /></ProtectedRoute>} />
          <Route path="/agent/tickets/:id" element={<ProtectedRoute roles={AGENT}><AgentTicketPage /></ProtectedRoute>} />
          <Route path="/review" element={<ProtectedRoute roles={REVIEWER}><ApplicationQueuePage /></ProtectedRoute>} />
          <Route path="/review/kyc" element={<ProtectedRoute roles={REVIEWER}><KycQueuePage /></ProtectedRoute>} />
          <Route path="/review/applications/:id" element={<ProtectedRoute roles={REVIEWER}><ApplicationReviewPage /></ProtectedRoute>} />
          <Route path="/unauthorized" element={<ProtectedRoute><PlaceholderPage title="No workspace for this account" description="This account does not have a portal workspace yet. Sign in with a customer, reviewer or agent account." /></ProtectedRoute>} />
          <Route path="*" element={<PlaceholderPage title="Page not found" description="This destination does not exist in the current WealthBridge workflow." />} />
        </Routes>
      </Box>
      <Footer />
    </Box>
  )
}
