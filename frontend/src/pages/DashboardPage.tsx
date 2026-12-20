import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { apiFetch } from '../api/client'
import PageHeader from '../components/PageHeader'
import { rule } from '../theme'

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
      setSuccess('Your details are saved.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save profile.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Box sx={{ minHeight: 320, display: 'grid', placeItems: 'center' }}><CircularProgress size={28} color="secondary" /></Box>

  const field = (name: keyof Profile, label: string, extra?: object) => (
    <TextField name={name} label={label} defaultValue={profile?.[name] ?? ''} fullWidth {...extra} />
  )

  return (
    <>
      <PageHeader title="Your details" description="We use these to check your identity and contact you about your applications. Keep them current." />
      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
      <Box component="form" onSubmit={updateProfile} sx={{ maxWidth: 880 }}>
        <FormSection title="About you" hint="As shown on your photo ID.">
          {field('firstName', 'First name')}
          {field('lastName', 'Last name')}
          {field('dateOfBirth', 'Date of birth', { type: 'date', slotProps: { inputLabel: { shrink: true } } })}
          {field('phoneNumber', 'Phone number', { type: 'tel', autoComplete: 'tel' })}
        </FormSection>
        <FormSection title="Home address" hint="Must match your proof of address.">
          <Box sx={{ gridColumn: '1 / -1' }}>{field('addressLine1', 'Address line 1', { autoComplete: 'address-line1' })}</Box>
          <Box sx={{ gridColumn: '1 / -1' }}>{field('addressLine2', 'Address line 2 (optional)', { autoComplete: 'address-line2' })}</Box>
          {field('city', 'Town or city', { autoComplete: 'address-level2' })}
          {field('region', 'County, state or region', { autoComplete: 'address-level1' })}
          {field('postalCode', 'Postcode', { autoComplete: 'postal-code' })}
          {field('country', 'Country', { autoComplete: 'country-name' })}
        </FormSection>
        <FormSection title="Work and income" hint="Some products have a minimum annual income.">
          {field('employerName', 'Employer')}
          {field('jobTitle', 'Job title')}
          {field('annualIncome', 'Annual income before tax', { type: 'number', slotProps: { htmlInput: { min: 0, step: 1000 } } })}
        </FormSection>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, pt: 3, flexWrap: 'wrap' }}>
          <Button type="submit" variant="contained" size="large" disabled={saving}>{saving ? 'Saving…' : 'Save details'}</Button>
          {success && <Typography role="status" color="success.main" sx={{ fontWeight: 600 }}>{success}</Typography>}
        </Box>
      </Box>
    </>
  )
}

function FormSection({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <Box component="section" sx={{ py: 3.5, borderTop: `1px solid ${rule}`, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '220px 1fr' }, gap: { xs: 2, md: 4 } }}>
      <Box>
        <Typography component="h2" variant="h3">{title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{hint}</Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, alignContent: 'start' }}>{children}</Box>
    </Box>
  )
}
