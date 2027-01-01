import { LoginForm } from '@/components/LoginForm'
import { Dashboard } from '@/features/dashboard/Dashboard'
import { InstallApp } from '@/features/install/InstallApp'
import { Language } from '@/features/settings/Language'

import { useAccount } from './useAccount'

export const AccountScreen = () => {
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
      <LoginForm error={error} isBusy={isBusy} onLogin={handleLogin} />
      <Language />
      <InstallApp />
    </main>
  )
}
