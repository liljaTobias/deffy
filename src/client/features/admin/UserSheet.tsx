import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'

import type { AdminUser, AdminUserAction } from '../../../shared/admin'

type UserSheetProps = {
  selection: AdminUser | 'create'
  onClose: (hasChanged: boolean) => void
}

export const UserSheet = ({ selection, onClose }: UserSheetProps) => {
  const { t, i18n } = useTranslation()
  const [isBusy, setBusy] = useState(false)
  const [error, setError] = useState<'admin.usernameTaken' | 'error.failed' | 'admin.copyFailed'>()
  const [result, setResult] = useState<{
    username: string
    action: AdminUserAction
    temporaryPassword?: string
  }>()
  const [hasCopied, setCopied] = useState(false)

  const handleAction = async (action: AdminUserAction, username: string) => {
    if (action !== 'create' && !window.confirm(t('admin.confirm.' + action, { username }))) return
    setBusy(true)
    setError(undefined)
    try {
      const { temporaryPassword } = await api<{ temporaryPassword?: string }>(
        '/admin/users',
        'POST',
        { action, username },
      )
      setResult({ username, action, temporaryPassword })
    } catch (error) {
      setError(
        error instanceof Error && error.message === 'usernameTaken'
          ? 'admin.usernameTaken'
          : 'error.failed',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async () => {
    if (!result?.temporaryPassword) return
    try {
      await navigator.clipboard.writeText(result.temporaryPassword)
      setCopied(true)
      setError(undefined)
    } catch {
      setError('admin.copyFailed')
    }
  }

  const formatDate = (date: number | null) =>
    date === null
      ? t('admin.unknown')
      : new Date(date).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const handleClose = () => onClose(Boolean(result))
  return (
    <Sheet
      title={selection === 'create' ? t('admin.create') : selection.username}
      isBusy={isBusy}
      onClose={handleClose}
    >
      {result && (
        <div className="grid gap-4">
          <p role="status" className="mt-0 text-base text-ink">
            {t('admin.success.' + result.action, { username: result.username })}
          </p>
          {result.temporaryPassword && (
            <>
              <label>
                {t('admin.temporaryPassword')}
                <input
                  className="mt-1"
                  readOnly
                  value={result.temporaryPassword}
                  onFocus={event => event.target.select()}
                />
              </label>
              <p className="mt-0">{t('admin.passwordHint')}</p>
              <button className="save" onClick={handleCopy}>
                {t(hasCopied ? 'admin.copied' : 'admin.copy')}
              </button>
            </>
          )}
          <button className="secondary" onClick={handleClose}>
            {t('admin.done')}
          </button>
        </div>
      )}
      {!result && selection === 'create' && (
        <form
          className="grid gap-5"
          onSubmit={event => {
            event.preventDefault()
            void handleAction(
              'create',
              String(new FormData(event.currentTarget).get('username')).trim(),
            )
          }}
        >
          <label>
            {t('auth.username')}
            <input
              className="mt-1"
              name="username"
              required
              pattern=".*\S.*"
              maxLength={64}
              autoComplete="off"
              disabled={isBusy}
            />
          </label>
          <button className="save" disabled={isBusy}>
            {t('admin.create')}
          </button>
        </form>
      )}
      {!result && selection !== 'create' && (
        <>
          <dl className="mb-5 grid gap-1 [&_dt]:text-sm [&_dt]:text-muted">
            <dt>{t('admin.createdAt')}</dt>
            <dd>{formatDate(selection.createdAt)}</dd>
            <dt className="mt-2">{t('admin.lastSignInAt')}</dt>
            <dd>{formatDate(selection.lastSignInAt)}</dd>
          </dl>
          <div className="grid gap-3">
            <button
              className="secondary"
              disabled={isBusy}
              onClick={() => handleAction('reset', selection.username)}
            >
              {t('admin.reset')}
            </button>
            {!selection.isDisabled && (
              <button
                className="secondary"
                disabled={isBusy}
                onClick={() => handleAction('signOut', selection.username)}
              >
                {t('admin.signOut')}
              </button>
            )}
            <button
              className="secondary"
              disabled={isBusy}
              onClick={() =>
                handleAction(selection.isDisabled ? 'enable' : 'disable', selection.username)
              }
            >
              {t(selection.isDisabled ? 'admin.enable' : 'admin.disable')}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </Sheet>
  )
}
