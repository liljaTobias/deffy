import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from './api'

export function Language({ persist = false }) {
  const { t, i18n } = useTranslation()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  async function change(locale: string) {
    setFailed(false)
    setBusy(true)
    try {
      if (persist) await api('/settings', 'PUT', { locale })
      await i18n.changeLanguage(locale)
    } catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return (
    <label>{t('settings.language')}
      <select disabled={busy} value={i18n.language} onChange={event => change(event.target.value)}>
        {['sv-SE', 'en-GB'].map(code => <option key={code} value={code}>
          {new Intl.DisplayNames([code], { type: 'language' }).of(code.split('-')[0])}
        </option>)}
      </select>
      {failed && <p role="alert">{t('error.failed')}</p>}
    </label>
  )
}

