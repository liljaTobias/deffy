import assert from 'node:assert/strict'
import { test } from 'node:test'

import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen } from '@/testDom'

import { AdminScreen } from './AdminScreen'

test('uses only admin endpoints to sign in, restore the session and sign out', async t => {
  initI18n()
  const requests: string[] = []
  const responses = [
    Response.json({ code: 'signedOut' }, { status: 401 }),
    Response.json({ code: 'invalidLogin' }, { status: 401 }),
    Response.json({ username: 'operator' }),
    Response.json({ username: 'operator' }),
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
  login.unmount()
  render(<AdminScreen />)
  await screen.findByText('Signed in as operator')
  click(en.auth.logout)
  await screen.findByLabelText(en.auth.username)
  assert.equal(screen.queryByText('Signed in as operator'), null)
  assert.deepEqual(requests, [
    'GET /api/admin/auth/me',
    'POST /api/admin/auth/login',
    'POST /api/admin/auth/login',
    'GET /api/admin/auth/me',
    'POST /api/admin/auth/logout',
  ])
})
