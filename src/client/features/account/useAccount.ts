import { useEffect, useState } from 'react'
import { getI18n } from 'react-i18next'

import { api } from '@/api'
import { loginError } from '@/loginError'

import type { Account } from '../../../shared/model'
import type { LoginError } from '@/loginError'
import type { FormEvent } from 'react'

export const useAccount = () => {
  const i18n = getI18n()
  const [account, setAccount] = useState<Account>()
  const [isBusy, setBusy] = useState(true)
  const [error, setError] = useState<LoginError>()
  const [temporary, setTemporary] = useState<{ username: string; password: string }>()
  const handleBack = () => {
    setTemporary(undefined)
    setError(undefined)
  }
  const handleSignOut = () => setAccount(undefined)

  useEffect(() => {
    window.addEventListener('signedOut', handleSignOut)
    const loadAccount = async () => {
      try {
        const user = await api<Account>('/auth/me')
        await i18n.changeLanguage(user.locale)
        setAccount(user)
      } catch (error) {
        if (error instanceof Error && error.message === 'signedOut') return
        setError('failed')
      } finally {
        setBusy(false)
      }
    }
    void loadAccount()
    return () => window.removeEventListener('signedOut', handleSignOut)
  }, [i18n])

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const credentials = temporary
      ? { ...temporary, newPassword: String(data.get('newPassword')) }
      : { username: String(data.get('username')), password: String(data.get('password')) }
    setBusy(true)
    setError(undefined)
    try {
      const user = await api<Account>('/auth/login', 'POST', credentials)
      await i18n.changeLanguage(user.locale)
      setTemporary(undefined)
      setAccount(user)
    } catch (error) {
      if (error instanceof Error && error.message === 'passwordChangeRequired') {
        setTemporary({ username: credentials.username, password: credentials.password })
      } else {
        const code = loginError(error)
        if (code === 'invalidLogin') {
          setTemporary(undefined)
        }
        setError(code)
      }
    } finally {
      setBusy(false)
    }
  }

  return {
    account,
    isBusy,
    error,
    handleLogin,
    handleSignOut,
    temporaryUsername: temporary?.username,
    handleBack,
  }
}
