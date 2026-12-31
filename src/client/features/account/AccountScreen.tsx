import { useTranslation } from 'react-i18next'

import { Dashboard } from '@/features/dashboard/Dashboard'
import { InstallApp } from '@/features/install/InstallApp'
import { Language } from '@/features/settings/Language'

import { useAccount } from './useAccount'

export const AccountScreen = () => {
  const { t } = useTranslation()
  const { account, isBusy, error, handleLogin, handleSignOut } = useAccount()

  if (account) {
    return (
      <Dashboard
        initialGoals={account.goals}
        username={account.username}
        onSignOut={handleSignOut}
      />
    )
  }
  return (
    <main className="login mt-[max(42px,16dvh)] grid max-w-[340px] grid-cols-1 gap-[30px] pb-[30px] [&_label]:font-[550]">
      <div className="brand mb-3 text-center text-[58px]">
        Deffy<span className="text-clay">.</span>
      </div>
      <form className="grid gap-5" onSubmit={handleLogin}>
        <label>
          {t('auth.username')}
          <input name="username" required autoComplete="username" maxLength={64} />
        </label>
        <label>
          {t('auth.password')}
          <input type="password" name="password" required autoComplete="current-password" />
        </label>
        {error && <p role="alert">{t('error.' + error)}</p>}
        <button className="save h-12" disabled={isBusy}>
          {t('auth.login')}
        </button>
      </form>
      <Language />
      <InstallApp />
    </main>
  )
}
