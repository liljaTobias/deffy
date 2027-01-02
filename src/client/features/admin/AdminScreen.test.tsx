import assert from 'node:assert/strict'
import { test } from 'node:test'

import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen, within } from '@/testDom'

import { AdminScreen } from './AdminScreen'

const OVERVIEW = {
  application: 'ok',
  database: 'ok',
  users: {
    count: 1,
    accounts: [{ username: 'reader', isDisabled: false, createdAt: null, lastSignInAt: null }],
  },
  usage: { inputTokens: 12345, outputTokens: 234, cacheHits: 17 },
}

test('uses only admin endpoints to sign in, restore the session and sign out', async t => {
  initI18n()
  const requests: string[] = []
  const responses = [
    Response.json({ code: 'signedOut' }, { status: 401 }),
    Response.json({ code: 'invalidLogin' }, { status: 401 }),
    Response.json({ username: 'operator' }),
    Response.json(OVERVIEW),
    Response.json({ username: 'operator' }),
    Response.json(OVERVIEW),
    new Response(null, { status: 204 }),
  ]
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    requests.push(request.method + ' ' + path)
    return responses.shift()
  })
  const login = render(<AdminScreen />)
  enter(await screen.findByLabelText(sv.auth.username), 'operator')
  enter(screen.getByLabelText(sv.auth.password), 'wrong')
  click(sv.auth.login)
  assert.equal((await screen.findByRole('alert')).textContent, sv.error.invalidLogin)
  enter(screen.getByRole('combobox'), 'en-GB')
  await screen.findByText(en.error.invalidLogin)
  enter(screen.getByLabelText(en.auth.password), 'correct')
  click(en.auth.login)
  await screen.findByText('Signed in as operator')
  await screen.findByText('reader')
  screen.getByText('1')
  screen.getByText('12,345')
  screen.getByText('234')
  screen.getByText('17')
  login.unmount()
  render(<AdminScreen />)
  await screen.findByText('Signed in as operator')
  await screen.findByText('reader')
  click(en.auth.logout)
  await screen.findByLabelText(en.auth.username)
  assert.equal(screen.queryByText('Signed in as operator'), null)
  assert.equal(screen.queryByText('reader'), null)
  assert.deepEqual(requests, [
    'GET /api/admin/auth/me',
    'POST /api/admin/auth/login',
    'POST /api/admin/auth/login',
    'GET /api/admin/overview',
    'GET /api/admin/auth/me',
    'GET /api/admin/overview',
    'POST /api/admin/auth/logout',
  ])
})

test('distinguishes errors and unavailable data from an empty overview in both languages', async t => {
  window.localStorage.clear()
  initI18n()
  const responses = [
    Response.json({ username: 'operator' }),
    Response.json({ code: 'internal' }, { status: 500 }),
    Response.json({ application: 'ok', database: 'unavailable', users: null, usage: null }),
    Response.json({
      ...OVERVIEW,
      users: { count: 0, accounts: [] },
      usage: { inputTokens: 0, outputTokens: 0, cacheHits: 0 },
    }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  render(<AdminScreen />)
  assert.equal(screen.getByRole('status').textContent, sv.admin.loading)
  assert.equal((await screen.findByRole('alert')).textContent, sv.admin.failed)
  enter(screen.getByRole('combobox'), 'en-GB')
  await screen.findByText(en.admin.failed)
  click(en.log.retry)
  assert.equal((await screen.findAllByText(en.admin.unavailable)).length, 3)
  assert.equal(screen.queryByText('0'), null)
  enter(screen.getByRole('combobox'), 'sv-SE')
  await screen.findByText(sv.admin.ok)
  assert.equal(screen.getAllByText(sv.admin.unavailable).length, 3)
  click(sv.log.retry)
  await screen.findByText(sv.admin.empty)
  assert.equal(screen.getAllByText('0').length, 4)
  enter(screen.getByRole('combobox'), 'en-GB')
  await screen.findByText(en.admin.empty)
  assert.equal(screen.queryByRole('button', { name: en.log.retry }), null)
})

test('drops the overview and returns to sign-in when a retry detects an expired session', async t => {
  window.localStorage.clear()
  initI18n()
  const responses = [
    Response.json({ username: 'operator' }),
    Response.json({ ...OVERVIEW, usage: null }),
    Response.json({ code: 'signedOut' }, { status: 401 }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  render(<AdminScreen />)
  await screen.findByText('reader')
  click(sv.log.retry)
  await screen.findByLabelText(sv.auth.username)
  assert.equal(screen.queryByText('reader'), null)
  assert.equal(screen.queryByText(sv.admin.system), null)
  assert.equal(screen.queryByRole('alert'), null)
})

test('retries session restoration after a temporary failure', async t => {
  window.localStorage.clear()
  initI18n()
  const responses = [
    Response.json({ code: 'internal' }, { status: 500 }),
    Response.json({ username: 'operator' }),
    Response.json(OVERVIEW),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  render(<AdminScreen />)
  assert.equal((await screen.findByRole('alert')).textContent, sv.error.failed)
  click(sv.log.retry)
  await screen.findByText('reader')
})

test('recovers from a duplicate username and dismisses the temporary password after creation', async t => {
  window.localStorage.setItem('locale', 'en-GB')
  initI18n()
  const responses = [
    Response.json({ username: 'operator' }),
    Response.json({ ...OVERVIEW, users: { count: 0, accounts: [] } }),
    Response.json({ code: 'usernameTaken' }, { status: 409 }),
    Response.json({ temporaryPassword: 'temporary password' }),
    Response.json(OVERVIEW),
  ]
  const actions: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    if (path === '/api/admin/users') {
      actions.push(JSON.parse(String(request.body)))
    }
    return responses.shift()
  })
  render(<AdminScreen />)
  await screen.findByText(en.admin.empty)
  click(en.admin.create)
  const sheet = within(screen.getByRole('dialog'))
  enter(sheet.getByLabelText(en.auth.username), 'taken')
  sheet.getByRole('button', { name: en.admin.create }).click()
  assert.equal((await sheet.findByRole('alert')).textContent, en.admin.usernameTaken)
  enter(sheet.getByLabelText(en.auth.username), ' reader ')
  sheet.getByRole('button', { name: en.admin.create }).click()
  await sheet.findByDisplayValue('temporary password')
  click(en.admin.copy)
  await sheet.findByText(en.admin.copyFailed)
  click(en.admin.done)
  await screen.findByText('reader')
  assert.equal(screen.queryByDisplayValue('temporary password'), null)
  assert.deepEqual(actions, [
    { action: 'create', username: 'taken' },
    { action: 'create', username: 'reader' },
  ])
})

test('confirms changes for the selected account and reloads its status after disabling it', async t => {
  window.localStorage.clear()
  initI18n()
  const responses = [
    Response.json({ username: 'operator' }),
    Response.json(OVERVIEW),
    Response.json({}),
    Response.json({
      ...OVERVIEW,
      users: { count: 1, accounts: [{ ...OVERVIEW.users.accounts[0], isDisabled: true }] },
    }),
  ]
  let action: unknown
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    if (path === '/api/admin/users') {
      action = JSON.parse(String(request.body))
    }
    return responses.shift()
  })
  let isConfirmed = false
  t.mock.method(window, 'confirm', () => isConfirmed)
  render(<AdminScreen />)
  await screen.findByText(sv.admin.active)
  click('Hantera reader')
  assert.equal(screen.getAllByText(sv.admin.unknown).length, 2)
  click(sv.admin.reset)
  assert.equal(action, undefined)
  isConfirmed = true
  click(sv.admin.disable)
  await screen.findByText(sv.admin.done)
  assert.deepEqual(action, { action: 'disable', username: 'reader' })
  click(sv.admin.done)
  await screen.findByText(sv.admin.disabled)
  click('Hantera reader')
  screen.getByRole('button', { name: sv.admin.enable })
  assert.equal(screen.queryByRole('button', { name: sv.admin.signOut }), null)
})
