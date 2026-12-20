import { FactCheckRounded, FolderSharedRounded, LogoutRounded } from '@mui/icons-material'
import { Box, Button, Chip, Container, Tab, Tabs, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'

export default function ReviewLayout({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const tab = pathname.startsWith('/review/kyc') ? '/review/kyc' : '/review'

  const signOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, mb: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box>
          <Chip label="Reviewer workspace" color="primary" size="small" sx={{ mb: 1 }} />
          <Typography component="h1" variant="h4" sx={{ fontWeight: 800 }}>{title}</Typography>
          <Typography sx={{ color: 'text.secondary' }}>{subtitle ?? user?.email}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {actions}
          <Button startIcon={<LogoutRounded />} variant="outlined" color="secondary" onClick={signOut}>Sign out</Button>
        </Box>
      </Box>
      <Tabs value={tab} sx={{ mb: 3, borderBottom: '1px solid #ECECE8' }}>
        <Tab value="/review" label="Applications" icon={<FolderSharedRounded />} iconPosition="start" component={RouterLink} to="/review" />
        <Tab value="/review/kyc" label="KYC documents" icon={<FactCheckRounded />} iconPosition="start" component={RouterLink} to="/review/kyc" />
      </Tabs>
      {children}
    </Container>
  )
}
