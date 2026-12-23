import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'

import type { Account } from '../../../shared/model'
import type { FormEvent } from 'react'

export const useAccount = () => {
  const { i18n } = useTranslation()
  const [account, setAccount] = useState<Account>()
  const [isBusy, setBusy] = useState(true)
  const [error, setError] = useState<'invalidLogin' | 'rateLimit' | 'failed'>()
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
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError(undefined)
    try {
      const user = await api<Account>('/auth/login', 'POST', credentials)
      await i18n.changeLanguage(user.locale)
      setAccount(user)
    } catch (error) {
      setError(
        error instanceof Error &&
          (error.message === 'invalidLogin' || error.message === 'rateLimit')
          ? error.message
          : 'failed',
      )
    } finally {
      setBusy(false)
    }
  }

  return { account, isBusy, error, handleLogin, handleSignOut }
}
