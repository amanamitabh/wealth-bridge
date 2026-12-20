import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiFetch, setAccessToken } from '../api/client'

export type MeResponse = {
  userId: string
  email: string
  roles: string[]
}

type AuthResponse = {
  accessToken: string
  accessTokenExpiresAtUtc: string
}

type AuthContextValue = {
  user: MeResponse | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<MeResponse>
  register: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// The refresh cookie is single-use (rotation with replay detection). Two concurrent refresh calls would send the
// same cookie twice; the backend treats the second as a replay and revokes the whole session. This happens on
// every page load in development (StrictMode runs effects twice) and with several tabs, so share one request.
let refreshInFlight: Promise<AuthResponse> | null = null

function refreshOnce(): Promise<AuthResponse> {
  refreshInFlight ??= apiFetch<AuthResponse>('/api/auth/refresh', { method: 'POST' })
    .finally(() => { refreshInFlight = null })
  return refreshInFlight
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MeResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const queryClient = useQueryClient()

  const loadMe = async () => {
    const me = await apiFetch<MeResponse>('/api/me')
    setUser(me)
    return me
  }

  const refreshSession = async () => {
    try {
      const auth = await refreshOnce()
      setAccessToken(auth.accessToken)
      await loadMe()
    } catch {
      setAccessToken(null)
      setUser(null)
    }
  }

  useEffect(() => {
    refreshSession().finally(() => setIsLoading(false))
  }, [])

  const login = async (email: string, password: string) => {
    const auth = await apiFetch<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setAccessToken(auth.accessToken)
    return loadMe()
  }

  const register = async (email: string, password: string) => {
    await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  }

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } finally {
      setAccessToken(null)
      setUser(null)
      // Drop cached data so the next user on this browser never sees the previous user's records.
      queryClient.clear()
    }
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
