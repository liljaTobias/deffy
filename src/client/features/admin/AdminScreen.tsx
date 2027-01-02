import { useTranslation } from 'react-i18next'

import { LoginForm } from '@/components/LoginForm'
import { Language } from '@/features/settings/Language'

import { Overview } from './Overview'
import { useAdmin } from './useAdmin'

export const AdminScreen = () => {
  const { t } = useTranslation()
  const { admin, session, handleRetry, isBusy, error, handleLogin, handleLogout } = useAdmin()

  if (session === 'loading') return <main role="status">{t('admin.loading')}</main>

  if (admin) {
    return (
      <>
        <header className="flex min-h-[100px] flex-wrap items-center justify-between gap-2 border-b border-line py-3 stacked:min-h-[76px]">
          <h1 className="brand text-[42px] phone:text-[28px]">
            Deffy<span className="text-clay">.</span> Admin
          </h1>
          <button className="secondary" disabled={isBusy} onClick={handleLogout}>
            {t('auth.logout')}
          </button>
        </header>
        <main className="grid grid-cols-1 gap-8 pt-4 pb-[calc(32px+env(safe-area-inset-bottom))] stacked:max-w-[540px]">
          <p className="wrap-anywhere">{t('admin.signedIn', { username: admin.username })}</p>
          {error && <p role="alert">{t('error.' + error)}</p>}
          <Overview />
          <div className="max-w-[340px] text-sm text-muted [&_select]:mt-1.5">
            <Language />
          </div>
        </main>
      </>
    )
  }

  return (
    <main className="login mt-[max(42px,16dvh)] grid max-w-[340px] grid-cols-1 gap-[30px] pb-[30px] [&_label]:font-[550]">
      <h1 className="brand text-center text-[40px]">
        Deffy<span className="text-clay">.</span> Admin
      </h1>
      {session === 'failed' ? (
        <>
          <p role="alert">{t('error.failed')}</p>
          <button className="secondary" onClick={handleRetry}>
            {t('log.retry')}
          </button>
        </>
      ) : (
        <LoginForm error={error} isBusy={isBusy} onLogin={handleLogin} />
      )}
      <Language />
    </main>
  )
}
