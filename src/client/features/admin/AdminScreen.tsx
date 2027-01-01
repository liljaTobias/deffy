import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { LoginForm } from '@/components/LoginForm'
import { Language } from '@/features/settings/Language'

import type { FormEvent } from 'react'

type Admin = { username: string }

export const AdminScreen = () => {
  const { t } = useTranslation()
  const [admin, setAdmin] = useState<Admin>()
  const [isLoading, setLoading] = useState(true)
  const [isBusy, setBusy] = useState(false)
  const [error, setError] = useState<'invalidLogin' | 'rateLimit' | 'failed'>()

  useEffect(() => {
    const loadAdmin = async () => {
      try {
        setAdmin(await api<Admin>('/admin/auth/me'))
      } catch (error) {
        if (error instanceof Error && error.message === 'signedOut') return
        setError('failed')
      } finally {
        setLoading(false)
      }
    }
    void loadAdmin()
  }, [])

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError(undefined)
    try {
      setAdmin(await api<Admin>('/admin/auth/login', 'POST', credentials))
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

  const handleLogout = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await api('/admin/auth/logout', 'POST', {})
      setAdmin(undefined)
    } catch {
      setError('failed')
    } finally {
      setBusy(false)
    }
  }

  if (isLoading) return <main role="status">{t('admin.loading')}</main>

  return (
    <main className="login mt-[max(42px,16dvh)] grid max-w-[340px] grid-cols-1 gap-[30px] pb-[30px] [&_label]:font-[550]">
      <h1 className="brand text-center text-[40px]">
        Deffy<span className="text-clay">.</span> Admin
      </h1>
      {admin ? (
        <div className="grid gap-5">
          <div className="text-center wrap-anywhere">
            {t('admin.signedIn', { username: admin.username })}
          </div>
          {error && <p role="alert">{t('error.' + error)}</p>}
          <button className="secondary" disabled={isBusy} onClick={handleLogout}>
            {t('auth.logout')}
          </button>
        </div>
      ) : (
        <LoginForm error={error} isBusy={isBusy} onLogin={handleLogin} />
      )}
      <Language />
    </main>
  )
}
