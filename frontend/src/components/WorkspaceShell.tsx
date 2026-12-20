import {
  BadgeOutlined, CloseRounded, FolderOpenOutlined, ForumOutlined, InboxOutlined, LogoutRounded, MenuRounded,
  PersonOutlineRounded,
} from '@mui/icons-material'
import { Box, Button, Drawer, IconButton, Typography, useMediaQuery, useTheme } from '@mui/material'
import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { hasAnyRole } from '../auth/roles'
import { canvas, rule } from '../theme'
import Brand from './Brand'

type NavItem = { to: string; label: string; icon: ReactNode; end?: boolean }

const CUSTOMER_NAV: NavItem[] = [
  { to: '/applications', label: 'Applications', icon: <FolderOpenOutlined fontSize="small" /> },
  { to: '/kyc', label: 'Identity documents', icon: <BadgeOutlined fontSize="small" /> },
  { to: '/support', label: 'Help and support', icon: <ForumOutlined fontSize="small" /> },
  { to: '/dashboard', label: 'Your details', icon: <PersonOutlineRounded fontSize="small" /> },
]

const REVIEWER_NAV: NavItem[] = [
  { to: '/review', label: 'Applications', icon: <FolderOpenOutlined fontSize="small" />, end: true },
  { to: '/review/kyc', label: 'Documents to verify', icon: <BadgeOutlined fontSize="small" /> },
]

const AGENT_NAV: NavItem[] = [
  { to: '/agent', label: 'Support tickets', icon: <InboxOutlined fontSize="small" /> },
]

function navFor(user: ReturnType<typeof useAuth>['user']) {
  if (hasAnyRole(user, ['Reviewer'])) return { section: 'Compliance review', items: REVIEWER_NAV }
  if (hasAnyRole(user, ['Agent'])) return { section: 'Customer support', items: AGENT_NAV }
  if (hasAnyRole(user, ['Customer'])) return { section: 'Your account', items: CUSTOMER_NAV }
  return { section: 'Account', items: [] }
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { section, items } = navFor(user)

  const signOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 2, py: 2.5 }}>
      <Box sx={{ px: 1, mb: 4 }}><Brand to={items[0]?.to ?? '/'} /></Box>
      <Typography sx={{ px: 1.25, mb: 1, fontSize: '0.8rem', fontWeight: 600, color: 'text.secondary' }}>{section}</Typography>
      <Box component="nav" aria-label={section} sx={{ display: 'grid', gap: 0.25 }}>
        {items.map((item) => (
          <Box
            key={item.to}
            component={NavLink}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            sx={{
              display: 'flex', alignItems: 'center', gap: 1.25, px: 1.25, py: 0.9, borderRadius: '8px',
              color: 'text.secondary', textDecoration: 'none', fontWeight: 550, fontSize: '0.92rem',
              border: '1px solid transparent',
              '&:hover': { color: 'text.primary', backgroundColor: 'rgba(37,37,37,.04)' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
              // The active item reads as a tab pulled onto the page.
              '&.active': { color: 'text.primary', backgroundColor: '#FFFFFF', borderColor: rule, '& svg': { color: 'primary.main' } },
            }}
          >
            {item.icon}
            {item.label}
          </Box>
        ))}
      </Box>
      <Box sx={{ mt: 'auto', pt: 3, px: 1.25 }}>
        <Typography variant="body2" title={user?.email?.toLowerCase()} sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.email?.toLowerCase()}</Typography>
        <Button size="small" startIcon={<LogoutRounded fontSize="small" />} onClick={signOut} sx={{ ml: -1, mt: 0.5, color: 'text.secondary' }}>Sign out</Button>
      </Box>
    </Box>
  )
}

/** Signed-in layout: navigation on the canvas, the current page on one white sheet. */
export default function WorkspaceShell() {
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up('md'))
  const [open, setOpen] = useState(false)

  return (
    <Box sx={{ minHeight: '100vh', backgroundColor: canvas, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '248px 1fr' } }}>
      {desktop ? (
        <Box component="aside" sx={{ position: 'sticky', top: 0, height: '100vh' }}>
          <Navigation />
        </Box>
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, minHeight: 56, borderBottom: 1, borderColor: 'divider' }}>
            <Brand />
            <IconButton aria-label="Open navigation" onClick={() => setOpen(true)}><MenuRounded /></IconButton>
          </Box>
          <Drawer open={open} onClose={() => setOpen(false)} slotProps={{ paper: { sx: { width: 280, backgroundColor: canvas } } }}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 1 }}>
              <IconButton aria-label="Close navigation" onClick={() => setOpen(false)}><CloseRounded /></IconButton>
            </Box>
            <Navigation onNavigate={() => setOpen(false)} />
          </Drawer>
        </>
      )}
      <Box
        component="main"
        sx={{
          backgroundColor: '#FFFFFF',
          minHeight: { md: 'calc(100vh - 16px)' },
          mt: { md: 2 },
          border: { md: `1px solid ${rule}` },
          borderRight: { md: 0 },
          borderBottom: { md: 0 },
          borderTopLeftRadius: { md: 16 },
          minWidth: 0,
        }}
      >
        <Box sx={{ maxWidth: 1120, px: { xs: 2.5, sm: 4, lg: 6 }, py: { xs: 3, md: 5 } }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  )
}
