import { useTranslation } from 'react-i18next'

import { LoginForm } from '@/components/LoginForm'
import { Dashboard } from '@/features/dashboard/Dashboard'
import { InstallApp } from '@/features/install/InstallApp'
import { Language } from '@/features/settings/Language'

import { useAccount } from './useAccount'

export const AccountScreen = () => {
  const { t } = useTranslation()
  const { account, isBusy, error, handleLogin, handleSignOut, temporaryUsername, handleBack } =
    useAccount()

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
      {temporaryUsername ? (
        <form className="grid gap-5" onSubmit={handleLogin}>
          <p className="wrap-anywhere">{t('auth.changeHint', { username: temporaryUsername })}</p>
          <input type="hidden" autoComplete="username" value={temporaryUsername} />
          <label>
            {t('auth.newPassword')}
            <input
              autoFocus
              type="password"
              autoComplete="new-password"
              name="newPassword"
              required
              minLength={12}
              maxLength={256}
              aria-describedby="passwordRules"
            />
          </label>
          <p id="passwordRules">{t('auth.passwordRules')}</p>
          {error && <p role="alert">{t('error.' + error)}</p>}
          <button className="save h-12" disabled={isBusy}>
            {t('auth.savePassword')}
          </button>
          <button type="button" className="secondary" disabled={isBusy} onClick={handleBack}>
            {t('log.back')}
          </button>
        </form>
      ) : (
        <LoginForm error={error} isBusy={isBusy} onLogin={handleLogin} />
      )}
      <Language />
      <InstallApp />
    </main>
  )
}
