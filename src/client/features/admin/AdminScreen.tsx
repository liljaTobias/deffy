import { useTranslation } from 'react-i18next'

import { LoginForm } from '@/components/LoginForm'
import { Language } from '@/features/settings/Language'

import { useAdmin } from './useAdmin'

export const AdminScreen = () => {
  const { t } = useTranslation()
  const { admin, isLoading, isBusy, error, handleLogin, handleLogout } = useAdmin()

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
