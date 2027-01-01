import { useTranslation } from 'react-i18next'

import type { LoginError } from '@/loginError'
import type { FormEvent } from 'react'

type LoginFormProps = {
  error?: LoginError
  isBusy: boolean
  onLogin: (event: FormEvent<HTMLFormElement>) => void
}

export const LoginForm = ({ error, isBusy, onLogin }: LoginFormProps) => {
  const { t } = useTranslation()
  return (
    <form className="grid gap-5" onSubmit={onLogin}>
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
  )
}
