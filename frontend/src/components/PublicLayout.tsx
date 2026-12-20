import { Box, Button, Container, Typography } from '@mui/material'
import { Link as RouterLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { homePathFor } from '../auth/roles'
import Brand from './Brand'

export default function PublicLayout() {
  const { user } = useAuth()

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Box component="header" sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 64 }}>
          <Brand />
          <Box component="nav" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {user ? (
              <Button component={RouterLink} to={homePathFor(user)} variant="contained" color="secondary">Go to your account</Button>
            ) : (
              <>
                <Button component={RouterLink} to="/login">Sign in</Button>
                <Button component={RouterLink} to="/register" variant="contained" color="secondary" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Open an account</Button>
              </>
            )}
          </Box>
        </Container>
      </Box>
      <Box component="main" sx={{ flex: 1 }}>
        <Outlet />
      </Box>
      <Box component="footer" sx={{ borderTop: 1, borderColor: 'divider', py: 3 }}>
        <Container maxWidth="lg" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1 }}>
          <Typography variant="body2" color="text.secondary">WealthBridge onboarding portal</Typography>
          <Typography variant="body2" color="text.secondary">Documents are stored privately and reviewed by our compliance team.</Typography>
        </Container>
      </Box>
    </Box>
  )
}
