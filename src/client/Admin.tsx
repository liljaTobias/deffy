import '@fontsource-variable/figtree'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import { createRoot } from 'react-dom/client'

import { AdminScreen } from '@/features/admin/AdminScreen'
import { initI18n } from '@/i18n'

import './style.css'

initI18n()
createRoot(document.getElementById('root')!).render(<AdminScreen />)
