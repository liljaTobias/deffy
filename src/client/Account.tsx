import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account } from '../shared/model'
import { api } from './api'
import Dashboard from './App'

import { Language } from './Language'

export default function AccountScreen() {
  const { t, i18n } = useTranslation()
  const [account, setAccount] = useState<Account | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const clear = () => setAccount(null)
    window.addEventListener('signedOut', clear)
    api<Account>('/auth/me').then(user => {
      i18n.changeLanguage(user.locale)
      setAccount(user)
    }).catch(error => {
      if (error.message !== 'signedOut') setError('failed')
    }).finally(() => setBusy(false))
    return () => window.removeEventListener('signedOut', clear)
  }, [i18n])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      const user = await api<Account>('/auth/login', 'POST', credentials)
      await i18n.changeLanguage(user.locale)
      setAccount(user)
    } catch (error) {
      setError(error instanceof Error && ['invalidLogin', 'rateLimit'].includes(error.message) ? error.message : 'failed')
    } finally { setBusy(false) }
  }

  if (account) return <Dashboard initialGoals={account.goals} username={account.username} signOut={() => setAccount(null)} />
  return (
    <main className="login">
      <div className="brand">Deffy<span>.</span></div>
      <form className="grid gap-5" onSubmit={login}>
        <label>{t('auth.username')}<input name="username" required autoComplete="username" maxLength={64} /></label>
        <label>{t('auth.password')}<input type="password" name="password" required autoComplete="current-password" /></label>
        {error && <p role="alert">{t('error.' + error)}</p>}
        <button className="save" disabled={busy}>{t('auth.login')}</button>
      </form>
      <Language />
    </main>
  )
}
