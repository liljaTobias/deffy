import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'

type LanguageProps = { shouldPersist?: boolean }

export const Language = ({ shouldPersist = false }: LanguageProps) => {
  const { t, i18n } = useTranslation()
  const [hasFailed, setFailed] = useState(false)
  const [isBusy, setBusy] = useState(false)
  const handleChange = async (locale: string) => {
    setFailed(false)
    setBusy(true)
    try {
      if (shouldPersist) {
        await api('/settings', 'PUT', { locale })
      }
      await i18n.changeLanguage(locale)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <label>
      {t('settings.language')}
      <select
        disabled={isBusy}
        value={i18n.language}
        onChange={event => handleChange(event.target.value)}
      >
        {['sv-SE', 'en-GB'].map(code => (
          <option key={code} value={code}>
            {new Intl.DisplayNames([code], { type: 'language' }).of(code.split('-')[0])}
          </option>
        ))}
      </select>
      {hasFailed && <p role="alert">{t('error.failed')}</p>}
    </label>
  )
}
