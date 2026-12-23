import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'

import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'

const loginLanguage = () => {
  try {
    if (window.localStorage.getItem('locale') === 'en-GB') return 'en-GB'
  } catch {
    // Browsers can block access to local storage.
  }
  return 'sv-SE'
}

export const initI18n = () => {
  const i18n = createInstance()
  i18n.on('languageChanged', language => {
    document.documentElement.lang = language
    try {
      window.localStorage.setItem('locale', language)
    } catch {
      // Keep the selected language for this session when storage is unavailable.
    }
  })
  i18n.use(initReactI18next).init({
    resources: { 'sv-SE': { translation: sv }, 'en-GB': { translation: en } },
    lng: loginLanguage(),
    fallbackLng: 'sv-SE',
    interpolation: { escapeValue: false },
  })
  return i18n
}
