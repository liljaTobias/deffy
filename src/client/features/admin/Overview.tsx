import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'

import { UserSheet } from './UserSheet'

import type { AdminOverview, AdminUser } from '../../../shared/admin'

const ROWS =
  'mt-3 grid grid-cols-[1fr_auto] gap-3 border-t border-line pt-3 text-right [&_dd]:font-[650] [&_dt]:text-left'

export const Overview = () => {
  const { t, i18n } = useTranslation()
  const [overview, setOverview] = useState<AdminOverview | 'failed'>()

  const [selection, setSelection] = useState<AdminUser | 'create'>()

  useEffect(() => {
    if (overview) return
    const loadOverview = async () => {
      try {
        setOverview(await api<AdminOverview>('/admin/overview'))
      } catch {
        setOverview('failed')
      }
    }

    void loadOverview()
  }, [overview])

  if (!overview) return <p role="status">{t('admin.loading')}</p>

  const retry = (
    <button className="secondary justify-self-start" onClick={() => setOverview(undefined)}>
      {t('log.retry')}
    </button>
  )
  if (overview === 'failed') {
    return (
      <div className="grid gap-3">
        <p role="alert">{t('admin.failed')}</p>
        {retry}
      </div>
    )
  }

  const { application, database, users, usage } = overview
  const numbers = new Intl.NumberFormat(i18n.language)
  return (
    <div className="grid grid-cols-2 gap-12 wrap-anywhere tabular-nums stacked:grid-cols-1 stacked:gap-8">
      <div className="grid content-start gap-8">
        <section>
          <h2>{t('admin.system')}</h2>
          <dl className={ROWS}>
            <dt>{t('admin.application')}</dt>
            <dd>{t('admin.' + application)}</dd>
            <dt>{t('admin.database')}</dt>
            <dd>{t('admin.' + database)}</dd>
          </dl>
        </section>
        <section>
          <h2>{t('admin.usage')}</h2>
          {usage ? (
            <dl className={ROWS}>
              <dt>{t('admin.inputTokens')}</dt>
              <dd>{numbers.format(usage.inputTokens)}</dd>
              <dt>{t('admin.outputTokens')}</dt>
              <dd>{numbers.format(usage.outputTokens)}</dd>
              <dt>{t('admin.cacheHits')}</dt>
              <dd>{numbers.format(usage.cacheHits)}</dd>
            </dl>
          ) : (
            <p>{t('admin.unavailable')}</p>
          )}
        </section>
        {(database === 'unavailable' || !users || !usage) && retry}
      </div>
      <section>
        <h2 className="mb-3 flex justify-between gap-3 border-b border-line pb-3">
          {t('admin.accounts')}
          {users && <span>{numbers.format(users.count)}</span>}
        </h2>
        {!users && <p>{t('admin.unavailable')}</p>}
        {users?.count === 0 && <p>{t('admin.empty')}</p>}
        {users && users.count > 0 && (
          <ul className="divide-y divide-line">
            {users.accounts.map(user => (
              <li
                className="flex items-center justify-between gap-3 py-3 first:pt-0"
                key={user.username}
              >
                <div>
                  <b className="whitespace-pre-wrap">{user.username}</b>
                  <p>{t(user.isDisabled ? 'admin.disabled' : 'admin.active')}</p>
                </div>
                <button
                  className="secondary shrink-0"
                  aria-label={t('admin.manage') + ' ' + user.username}
                  onClick={() => setSelection(user)}
                >
                  {t('admin.manage')}
                </button>
              </li>
            ))}
          </ul>
        )}
        {users && (
          <button className="save mt-3 px-5" onClick={() => setSelection('create')}>
            {t('admin.create')}
          </button>
        )}
        {selection && (
          <UserSheet
            selection={selection}
            onClose={hasChanged => {
              setSelection(undefined)
              if (hasChanged) {
                setOverview(undefined)
              }
            }}
          />
        )}
      </section>
    </div>
  )
}
