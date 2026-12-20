import { Box, CircularProgress } from '@mui/material'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { hasAnyRole, homePathFor, type Role } from './auth/roles'
import PublicLayout from './components/PublicLayout'
import WorkspaceShell from './components/WorkspaceShell'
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

function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: readonly Role[] }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>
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
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<PlaceholderPage title="This page doesn't exist" description="The link may be out of date. Head back to the start and try again." />} />
      </Route>

      <Route element={<ProtectedRoute><WorkspaceShell /></ProtectedRoute>}>
        <Route path="/dashboard" element={<ProtectedRoute roles={CUSTOMER}><DashboardPage /></ProtectedRoute>} />
        <Route path="/applications" element={<ProtectedRoute roles={CUSTOMER}><ApplicationsPage /></ProtectedRoute>} />
        <Route path="/kyc" element={<ProtectedRoute roles={CUSTOMER}><KycPage /></ProtectedRoute>} />
        <Route path="/support" element={<ProtectedRoute roles={CUSTOMER}><CustomerSupportPage /></ProtectedRoute>} />
        <Route path="/agent" element={<ProtectedRoute roles={AGENT}><AgentQueuePage /></ProtectedRoute>} />
        <Route path="/agent/tickets/:id" element={<ProtectedRoute roles={AGENT}><AgentTicketPage /></ProtectedRoute>} />
        <Route path="/review" element={<ProtectedRoute roles={REVIEWER}><ApplicationQueuePage /></ProtectedRoute>} />
        <Route path="/review/kyc" element={<ProtectedRoute roles={REVIEWER}><KycQueuePage /></ProtectedRoute>} />
        <Route path="/review/applications/:id" element={<ProtectedRoute roles={REVIEWER}><ApplicationReviewPage /></ProtectedRoute>} />
        <Route path="/unauthorized" element={<PlaceholderPage title="There's no workspace for this account" description="This account doesn't have access to the customer, review or support areas. Ask an administrator to assign a role." />} />
      </Route>
    </Routes>
  )
}
