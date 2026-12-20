import { VisibilityOffRounded, VisibilityRounded } from '@mui/icons-material'
import { Alert, Box, Button, IconButton, InputAdornment, TextField, Typography } from '@mui/material'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { homePathFor } from '../auth/roles'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const justRegistered = (useLocation().state as { registered?: boolean } | null)?.registered === true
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
    <AuthCard title="Sign in" subtitle="Pick up your application where you left it.">
      <Box component="form" onSubmit={submit} noValidate>
        {justRegistered && !error && <Alert severity="success" sx={{ mb: 2 }}>Your account is ready. Sign in to start your application.</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} fullWidth required margin="normal" autoComplete="email" />
        <TextField label="Password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} fullWidth required margin="normal" autoComplete="current-password" slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton onClick={() => setShowPassword((visible) => !visible)} edge="end" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <VisibilityOffRounded /> : <VisibilityRounded />}</IconButton></InputAdornment> } }} />
        <Button type="submit" variant="contained" fullWidth size="large" disabled={submitting} sx={{ mt: 2 }}>{submitting ? 'Signing in…' : 'Sign in'}</Button>
        <Typography sx={{ mt: 3, color: 'text.secondary' }}>New to WealthBridge? <RouterLink to="/register">Create an account</RouterLink></Typography>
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
      setError("The two passwords don't match. Type them again.")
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
    <AuthCard title="Create your account" subtitle="You'll use this to apply, upload documents and hear from us.">
      <Box component="form" onSubmit={submit} noValidate>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} fullWidth required margin="normal" autoComplete="email" />
        <TextField label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} fullWidth required margin="normal" autoComplete="new-password" />
        <TextField label="Confirm password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} fullWidth required margin="normal" autoComplete="new-password" />
        <Button type="submit" variant="contained" fullWidth size="large" disabled={submitting} sx={{ mt: 2 }}>{submitting ? 'Creating account…' : 'Create account'}</Button>
        <Typography sx={{ mt: 3, color: 'text.secondary' }}>Already have an account? <RouterLink to="/login">Sign in</RouterLink></Typography>
      </Box>
    </AuthCard>
  )
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <Box sx={{ px: 3, py: { xs: 6, md: 10 }, display: 'flex', justifyContent: 'center' }}>
      <Box sx={{ width: '100%', maxWidth: 400 }}>
        <Typography component="h1" variant="h1">{title}</Typography>
        <Typography sx={{ color: 'text.secondary', mt: 1, mb: 2 }}>{subtitle}</Typography>
        {children}
      </Box>
    </Box>
  )
}
