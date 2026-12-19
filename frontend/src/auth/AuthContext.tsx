import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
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
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MeResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const loadMe = async () => {
    const me = await apiFetch<MeResponse>('/api/me')
    setUser(me)
  }

  const refreshSession = async () => {
    try {
      const auth = await apiFetch<AuthResponse>('/api/auth/refresh', { method: 'POST' })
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
    await loadMe()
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
