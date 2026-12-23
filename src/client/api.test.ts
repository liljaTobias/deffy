import assert from 'node:assert/strict'
import test from 'node:test'

import { api } from './api'

test('reports API error codes and falls back when a code is missing or malformed', async t => {
  let body: unknown = { code: 'invalidLogin' }
  t.mock.method(globalThis, 'fetch', async () => Response.json(body, { status: 401 }))
  const login = () => api('/auth/login', 'POST', {})
  await assert.rejects(login, { message: 'invalidLogin' })
  body = { code: 123 }
  await assert.rejects(login, { message: 'failed' })
  body = null
  await assert.rejects(login, { message: 'failed' })
})
