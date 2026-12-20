import { LogoutRounded } from '@mui/icons-material'
import { Box, Button, Chip, Container, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'

export default function AgentLayout({ title, subtitle, actions, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const signOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, mb: 3, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Chip label="Agent workspace" color="primary" size="small" sx={{ mb: 1 }} />
          <Typography component="h1" variant="h4" sx={{ fontWeight: 800, wordBreak: 'break-word' }}>{title}</Typography>
          <Typography component="div" sx={{ color: 'text.secondary' }}>{subtitle ?? user?.email}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
          {actions}
          <Button startIcon={<LogoutRounded />} variant="outlined" color="secondary" onClick={signOut}>Sign out</Button>
        </Box>
      </Box>
      {children}
    </Container>
  )
}
