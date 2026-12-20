import { AccountCircleRounded, SupportAgentRounded, DescriptionRounded, LogoutRounded, PersonRounded, SecurityRounded } from '@mui/icons-material'
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Container, TextField, Typography } from '@mui/material'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client'
import { useAuth } from '../auth/AuthContext'

type Profile = {
  userId: string
  firstName: string | null
  lastName: string | null
  dateOfBirth: string | null
  phoneNumber: string | null
  addressLine1: string | null
  addressLine2: string | null
  city: string | null
  region: string | null
  postalCode: string | null
  country: string | null
  employerName: string | null
  jobTitle: string | null
  annualIncome: number | null
}

export default function DashboardPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    apiFetch<Profile>('/api/profile')
      .then(setProfile)
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Unable to load profile.'))
      .finally(() => setLoading(false))
  }, [])

  const updateProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) || '')
    const body = {
      firstName: value('firstName') || null,
      lastName: value('lastName') || null,
      dateOfBirth: value('dateOfBirth') || null,
      phoneNumber: value('phoneNumber') || null,
      addressLine1: value('addressLine1') || null,
      addressLine2: value('addressLine2') || null,
      city: value('city') || null,
      region: value('region') || null,
      postalCode: value('postalCode') || null,
      country: value('country') || null,
      employerName: value('employerName') || null,
      jobTitle: value('jobTitle') || null,
      annualIncome: value('annualIncome') ? Number(value('annualIncome')) : null,
    }

    try {
      const saved = await apiFetch<Profile>('/api/profile', { method: 'PUT', body: JSON.stringify(body) })
      setProfile(saved)
      setSuccess('Profile saved successfully.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save profile.')
    } finally {
      setSaving(false)
    }
  }

  const signOut = async () => {
    await logout()
    navigate('/')
  }

  if (loading) return <Box sx={{ minHeight: 520, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, mb: 4, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box>
          <Typography component="h1" variant="h3" sx={{ fontWeight: 800, mb: 0.5 }}>Customer dashboard</Typography>
          <Typography sx={{ color: 'text.secondary' }}>{user?.email}</Typography>
        </Box>
        <Button startIcon={<LogoutRounded />} variant="outlined" color="secondary" onClick={signOut}>Sign out</Button>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '230px 1fr' }, gap: 3 }}>
        <Card sx={{ alignSelf: 'start' }}>
          <CardContent>
            <Chip icon={<SecurityRounded />} label="Customer account" color="primary" sx={{ mb: 2 }} />
            <Typography variant="h6" sx={{ fontWeight: 800, mb: 1 }}>Your workspace</Typography>
            <Button fullWidth startIcon={<PersonRounded />} sx={{ justifyContent: 'flex-start', background: 'rgba(255,90,31,.08)' }}>Profile</Button>
            <Button fullWidth startIcon={<DescriptionRounded />} sx={{ justifyContent: 'flex-start', mt: 1 }} onClick={() => navigate('/applications')}>Applications</Button>
            <Button fullWidth startIcon={<AccountCircleRounded />} sx={{ justifyContent: 'flex-start', mt: 1 }} onClick={() => navigate('/kyc')}>KYC documents</Button>
            <Button fullWidth startIcon={<SupportAgentRounded />} sx={{ justifyContent: 'flex-start', mt: 1 }} onClick={() => navigate('/support')}>Support</Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Typography variant="h5" sx={{ fontWeight: 800, mb: 0.5 }}>Personal profile</Typography>
            <Typography sx={{ color: 'text.secondary', mb: 3 }}>Keep your contact and employment details up to date.</Typography>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
            <Box component="form" onSubmit={updateProfile}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                <TextField name="firstName" label="First name" defaultValue={profile?.firstName ?? ''} />
                <TextField name="lastName" label="Last name" defaultValue={profile?.lastName ?? ''} />
                <TextField name="dateOfBirth" label="Date of birth" type="date" defaultValue={profile?.dateOfBirth ?? ''} slotProps={{ inputLabel: { shrink: true } }} />
                <TextField name="phoneNumber" label="Phone number" defaultValue={profile?.phoneNumber ?? ''} />
                <TextField name="addressLine1" label="Address line 1" defaultValue={profile?.addressLine1 ?? ''} />
                <TextField name="addressLine2" label="Address line 2" defaultValue={profile?.addressLine2 ?? ''} />
                <TextField name="city" label="City" defaultValue={profile?.city ?? ''} />
                <TextField name="region" label="State / region" defaultValue={profile?.region ?? ''} />
                <TextField name="postalCode" label="Postal code" defaultValue={profile?.postalCode ?? ''} />
                <TextField name="country" label="Country" defaultValue={profile?.country ?? ''} />
                <TextField name="employerName" label="Employer" defaultValue={profile?.employerName ?? ''} />
                <TextField name="jobTitle" label="Job title" defaultValue={profile?.jobTitle ?? ''} />
                <TextField name="annualIncome" label="Annual income" type="number" defaultValue={profile?.annualIncome ?? ''} />
              </Box>
              <Button type="submit" variant="contained" size="large" disabled={saving} sx={{ mt: 3 }}>{saving ? 'Saving…' : 'Save profile'}</Button>
            </Box>
          </CardContent>
        </Card>
      </Box>
    </Container>
  )
}
