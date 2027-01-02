import { useEffect, useState } from 'react'

import { api } from '@/api'
import { loginError } from '@/loginError'

import type { LoginError } from '@/loginError'
import type { FormEvent } from 'react'

type Admin = { username: string }

export const useAdmin = () => {
  const [admin, setAdmin] = useState<Admin>()
  const [session, setSession] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [isBusy, setBusy] = useState(false)
  const [error, setError] = useState<LoginError>()

  useEffect(() => {
    const loadAdmin = async () => {
      try {
        setAdmin(await api<Admin>('/admin/auth/me'))
      } catch (error) {
        if (!(error instanceof Error && error.message === 'signedOut')) {
          setSession('failed')
          return
        }
      }
      setSession('ready')
    }

    if (session === 'loading') {
      void loadAdmin()
    }
  }, [session])

  const handleRetry = () => setSession('loading')

  useEffect(() => {
    const handleSignOut = () => {
      setAdmin(undefined)
      setError(undefined)
    }
    window.addEventListener('signedOut', handleSignOut)
    return () => window.removeEventListener('signedOut', handleSignOut)
  }, [])

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError(undefined)
    try {
      setAdmin(await api<Admin>('/admin/auth/login', 'POST', credentials))
    } catch (error) {
      setError(loginError(error))
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await api('/admin/auth/logout', 'POST', {})
      setAdmin(undefined)
    } catch (error) {
      if (error instanceof Error && error.message === 'signedOut') return
      setError('failed')
    } finally {
      setBusy(false)
    }
  }

  return { admin, session, handleRetry, isBusy, error, handleLogin, handleLogout }
}
