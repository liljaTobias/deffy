import { createRoot } from 'react-dom/client'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import sv from './locales/sv-SE.json'
import en from './locales/en-GB.json'
import '@fontsource-variable/figtree'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import './style.css'
import App from './Account'

i18n.on('languageChanged', language => {
  document.documentElement.lang = language
  localStorage.setItem('locale', language)
})

i18n.use(initReactI18next).init({
  resources: { 'sv-SE': { translation: sv }, 'en-GB': { translation: en } },
  lng: localStorage.getItem('locale') || 'sv-SE',
  fallbackLng: 'sv-SE',
  interpolation: { escapeValue: false }
})

createRoot(document.getElementById('root')!).render(<App />)
