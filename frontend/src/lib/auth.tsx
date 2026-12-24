import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, setToken } from './api'
import type { User } from './types'

interface AuthState {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  register: (payload: Record<string, any>) => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  setLanguage: (lang: 'ar' | 'en') => void
}

const AuthContext = createContext<AuthState>({} as AuthState)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('civicmind_token')
    if (!token) {
      setLoading(false)
      return
    }
    api
      .me()
      .then((me: User) => {
        setUser(me)
        if (!localStorage.getItem('civicmind_lang')) localStorage.setItem('civicmind_lang', me.preferred_language || 'en')
      })
      .catch(() => setToken(null))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const data: any = await api.login(email, password)
    setToken(data.access_token)
    localStorage.setItem('civicmind_lang', data.user.preferred_language || 'en')
    setUser(data.user)
    return data.user as User
  }, [])

  const register = useCallback(async (payload: Record<string, any>) => {
    const data: any = await api.register(payload)
    setToken(data.access_token)
    localStorage.setItem('civicmind_lang', data.user.preferred_language || 'en')
    setUser(data.user)
    return data.user as User
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* token already invalid */
    }
    setToken(null)
    setUser(null)
  }, [])

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('civicmind_token')) return
    try {
      setUser(await api.me())
    } catch {
      /* ignore */
    }
  }, [])

  const setLanguage = useCallback((lang: 'ar' | 'en') => {
    localStorage.setItem('civicmind_lang', lang)
    if (user) api.updateMe({ preferred_language: lang }).catch(() => undefined)
  }, [user])

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh, setLanguage }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
