import assert from 'node:assert/strict'
import { test } from 'node:test'

import { InstallAppProvider } from '@/features/install/InstallAppProvider'
import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen, waitFor } from '@/testDom'

import { AccountScreen } from './AccountScreen'

test('falls back to Swedish for an unsupported login locale and missing English text', async () => {
  window.localStorage.setItem('locale', 'fr-FR')
  const i18n = initI18n()
  assert.equal(document.documentElement.lang, 'sv-SE')
  assert.equal(i18n.t('auth.login'), sv.auth.login)
  await i18n.changeLanguage('en-GB')
  i18n.removeResourceBundle('en-GB', 'translation')
  assert.equal(i18n.t('auth.login'), sv.auth.login)
})

test('defaults to Swedish and switches languages when browser storage is blocked', async t => {
  const blockStorage = () => {
    throw new Error('Storage disabled')
  }
  t.mock.method(window.Storage.prototype, 'getItem', blockStorage)
  t.mock.method(window.Storage.prototype, 'setItem', blockStorage)
  const i18n = initI18n()
  assert.equal(i18n.t('auth.login'), sv.auth.login)
  await i18n.changeLanguage('en-GB')
  assert.equal(i18n.t('auth.login'), en.auth.login)
})

test('starts in Swedish, restores the login language and applies the account language on sign-in', async t => {
  window.localStorage.clear()
  let sessionChecks = 0
  const updates: unknown[] = []
  const meal = {
    id: 1,
    name: 'Gröt med mjölk',
    time: '08:00',
    source: 'manual',
    calories: 200,
    protein: 7.5,
    carbs: 30,
    fat: 5,
  }
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    if (path === '/api/auth/me') {
      sessionChecks++
      return Response.json({ code: 'signedOut' }, { status: 401 })
    }
    if (path === '/api/auth/login') {
      return Response.json({
        username: 'alice',
        locale: 'sv-SE',
        goals: { calories: null, protein: null, carbs: null, fat: null },
      })
    }
    if (path.startsWith('/api/meals?date=')) {
      return Response.json([{ ...meal, date: path.split('=')[1] }])
    }
    if (path === '/api/settings' && request.method === 'PUT') {
      const body: unknown = JSON.parse(String(request.body))
      updates.push(body)
      return Response.json(body)
    }
    throw new Error('Unexpected request ' + path)
  })

  initI18n()
  const login = render(
    <InstallAppProvider>
      <AccountScreen />
    </InstallAppProvider>,
  )
  assert.equal(document.documentElement.lang, 'sv-SE')
  screen.getByLabelText(sv.auth.username)
  enter(screen.getByRole('combobox', { name: sv.settings.language }), 'en-GB')
  await screen.findByLabelText(en.auth.username)
  assert.equal(document.documentElement.lang, 'en-GB')
  assert.equal(window.localStorage.getItem('locale'), 'en-GB')
  assert.deepEqual(updates, [])
  window.dispatchEvent(
    Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: 'dismissed' as const, platform: 'web' }),
    }),
  )
  await screen.findByRole('button', { name: en.install.add })
  login.unmount()

  initI18n()
  render(
    <InstallAppProvider>
      <AccountScreen />
    </InstallAppProvider>,
  )
  window.dispatchEvent(
    Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: 'dismissed' as const, platform: 'web' }),
    }),
  )
  enter(screen.getByLabelText(en.auth.username), 'alice')
  enter(screen.getByLabelText(en.auth.password), 'test password')
  const signIn = screen.getByRole('button', { name: en.auth.login })
  await waitFor(() => assert.ok(!signIn.hasAttribute('disabled')))
  click(en.auth.login)
  await screen.findByText(meal.name)
  screen.getByText(sv.log.title)
  screen.getByText('7,5')
  assert.equal(document.documentElement.lang, 'sv-SE')
  click(sv.settings.title)
  await screen.findByRole('button', { name: sv.install.add })
  enter(screen.getByRole('combobox', { name: sv.settings.language }), 'en-GB')
  await screen.findByText(en.settings.goals)
  await screen.findByRole('button', { name: en.install.add })
  assert.deepEqual(updates, [{ locale: 'en-GB' }])
  click(en.settings.close)
  screen.getByText(en.log.title)
  screen.getByText('7.5')
  screen.getByText(meal.name)
  assert.equal(sessionChecks, 2)
})
