import { VisibilityOffRounded, VisibilityRounded } from '@mui/icons-material'
import { Alert, Box, Button, Card, CardContent, IconButton, InputAdornment, TextField, Typography } from '@mui/material'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { homePathFor } from '../auth/roles'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const me = await login(email.trim(), password)
      navigate(homePathFor(me), { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign-in failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to manage applications and documents.">
      <Box component="form" onSubmit={submit} noValidate>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} fullWidth required margin="normal" autoComplete="email" />
        <TextField label="Password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} fullWidth required margin="normal" autoComplete="current-password" slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton onClick={() => setShowPassword((visible) => !visible)} edge="end" aria-label="Toggle password visibility">{showPassword ? <VisibilityOffRounded /> : <VisibilityRounded />}</IconButton></InputAdornment> } }} />
        <Button type="submit" variant="contained" fullWidth size="large" disabled={submitting} sx={{ mt: 2 }}>{submitting ? 'Signing in…' : 'Sign in'}</Button>
        <Typography sx={{ mt: 3, textAlign: 'center', color: 'text.secondary' }}>New to WealthBridge? <RouterLink to="/register">Create an account</RouterLink></Typography>
      </Box>
    </AuthCard>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await register(email.trim(), password)
      navigate('/login', { state: { registered: true } })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Create your account" subtitle="Register to begin a secure wealth application.">
      <Box component="form" onSubmit={submit} noValidate>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} fullWidth required margin="normal" autoComplete="email" />
        <TextField label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} fullWidth required margin="normal" autoComplete="new-password" />
        <TextField label="Confirm password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} fullWidth required margin="normal" autoComplete="new-password" />
        <Button type="submit" variant="contained" fullWidth size="large" disabled={submitting} sx={{ mt: 2 }}>{submitting ? 'Creating account…' : 'Create account'}</Button>
        <Typography sx={{ mt: 3, textAlign: 'center', color: 'text.secondary' }}>Already registered? <RouterLink to="/login">Sign in</RouterLink></Typography>
      </Box>
    </AuthCard>
  )
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <Box sx={{ minHeight: 'calc(100vh - 140px)', display: 'grid', placeItems: 'center', px: 2, py: 6, background: 'radial-gradient(circle at 100% 0%, rgba(255,90,31,.10), transparent 28%), #F7F7F5' }}>
      <Card sx={{ width: '100%', maxWidth: 520 }}>
        <CardContent sx={{ p: { xs: 3, md: 5 } }}>
          <Typography component="h1" variant="h4" sx={{ fontWeight: 800, mb: 1 }}>{title}</Typography>
          <Typography sx={{ color: 'text.secondary', mb: 3 }}>{subtitle}</Typography>
          {children}
        </CardContent>
      </Card>
    </Box>
  )
}
