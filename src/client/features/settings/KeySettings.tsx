import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'

import type { FormEvent } from 'react'

type KeyStatus = { enabled: boolean; saved: boolean }

export const KeySettings = () => {
  const { t } = useTranslation()
  const [status, setStatus] = useState<KeyStatus>()
  const [isBusy, setBusy] = useState(false)
  const [error, setError] = useState<'ai.invalidKey' | 'error.failed'>()
  useEffect(() => {
    const loadStatus = async () => {
      try {
        setStatus(await api<KeyStatus>('/settings/api-key'))
      } catch {
        setError('error.failed')
      }
    }
    void loadStatus()
  }, [])

  const handleUpdate = async (key?: string) => {
    if (!key && !confirm(t('ai.confirm'))) return
    setBusy(true)
    setError(undefined)
    try {
      await api('/settings/api-key', key ? 'PUT' : 'DELETE', key ? { key } : {})
      setStatus({ enabled: !!status?.enabled, saved: !!key })
    } catch (error) {
      setError(
        error instanceof Error && error.message === 'invalidKey' ? 'ai.invalidKey' : 'error.failed',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const key = String(new FormData(form).get('key'))
    form.reset()
    void handleUpdate(key)
  }

  return (
    <details className="border-t border-line pb-2.5">
      <summary className="list-item py-3 font-semibold">
        {t('ai.key')}{' '}
        {status?.saved && (
          <span className="float-right text-[14px] text-[#586731]">{t('ai.saved')}</span>
        )}
      </summary>
      {status?.enabled && (
        <form onSubmit={handleSubmit} className="grid gap-3">
          <input
            type="password"
            name="key"
            required
            maxLength={503}
            autoComplete="off"
            placeholder="sk-…"
            aria-label={t('ai.key')}
          />
          <button className="secondary" disabled={isBusy}>
            {t(status.saved ? 'ai.replace' : 'ai.store')}
          </button>
        </form>
      )}
      {status && !status.enabled && <p>{t('ai.noSecret')}</p>}
      {status?.saved && (
        <button
          className="mx-auto mt-1 rounded-xl px-3 text-danger"
          disabled={isBusy}
          onClick={() => handleUpdate()}
        >
          {t('ai.removeKey')}
        </button>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </details>
  )
}
