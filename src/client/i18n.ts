import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'

import en from './locales/en-GB.json'
import sv from './locales/sv-SE.json'

export const initI18n = () => {
  const i18n = createInstance()
  i18n.on('languageChanged', language => {
    document.documentElement.lang = language
    window.localStorage.setItem('locale', language)
  })
  i18n.use(initReactI18next).init({
    resources: { 'sv-SE': { translation: sv }, 'en-GB': { translation: en } },
    lng: window.localStorage.getItem('locale') === 'en-GB' ? 'en-GB' : 'sv-SE',
    fallbackLng: 'sv-SE',
    interpolation: { escapeValue: false },
  })
  return i18n
}
