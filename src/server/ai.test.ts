import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'

import { scale, totals } from '../shared/meals'
import { setPassword } from './accounts'
import { aiRoutes } from './ai'
import { createApp } from './api'
import { API_KEYS, openDatabase } from './db'

const EGG = {
  name: 'Ägg',
  amount: 50,
  unit: 'g' as const,
  uncertain: true,
  calories: 75,
  protein: 6.1,
  carbs: 0.5,
  fat: 5,
}
const MILK = { ...EGG, name: 'Mjölk', amount: 100, unit: 'ml', calories: 50 }
const ESTIMATE = { name: 'Frukost', items: [EGG, MILK] }

test('keeps API keys private and persists only reviewed estimates', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const origin = 'http://localhost:3000'
  const app = createApp(db, origin, aiRoutes(db, randomBytes(32).toString('hex')))
  const login = async (username: string) => {
    const password = 'local test fixture'
    await setPassword(db, 'create', username, password)
    const agent = request.agent(app).set('Origin', origin)
    await agent.post('/api/auth/login').send({ username, password }).expect(200)
    return agent
  }
  const alice = await login('alice')
  const bob = await login('bob')
  const path = '/api/settings/api-key'
  const key = 'sk-local-key-example'
  const description = 'An egg and milk'
  const estimate = () => alice.post('/api/meals/estimate').send({ description })
  await estimate().expect(400, { code: 'missingKey' })
  await alice.put(path).send({ key: 'bad' }).expect(400)
  await alice.put(path).send({ key }).expect(204)
  const stored = db.select().from(API_KEYS).get()!
  assert.ok(!stored.encrypted.includes(key))
  await alice.get(path).expect(200, { enabled: true, saved: true })
  await bob.get(path).expect(200, { enabled: true, saved: false })
  await bob.post('/api/meals/estimate').send({ description }).expect(400)
  await bob.delete(path).send({}).expect(204)
  let response: unknown = ESTIMATE
  let status = 200
  const mock = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + key)
    const body: unknown = JSON.parse(String(init.body))
    assert.partialDeepStrictEqual(body, {
      input: description,
      store: false,
      text: { format: { strict: true } },
    })
    assert.ok(
      body &&
        typeof body === 'object' &&
        'instructions' in body &&
        typeof body.instructions === 'string',
    )
    assert.match(body.instructions, /in Swedish/)
    return Response.json(
      {
        status: 'completed',
        output: [
          { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(response) }] },
        ],
      },
      { status },
    )
  })
  await estimate().expect(200, ESTIMATE)
  assert.equal(mock.mock.callCount(), 1)
  const day = '/api/meals?date=2026-12-22'
  await alice.get(day).expect(200, [])
  const meal = { ...ESTIMATE, source: 'ai', date: '2026-12-22', time: '09:00' }
  const saved = { ...meal, ...totals(ESTIMATE.items), id: 1 }
  await alice
    .post('/api/meals')
    .send({ ...meal, calories: 9 })
    .expect(201, saved)
  await alice.get(day).expect(200, [saved])
  await bob.get(day).expect(200, [])
  const edited = { ...meal, source: undefined, items: [scale(EGG, 100)] }
  await alice.patch('/api/meals/1').send(edited).expect(200)
  await alice.get(day).expect(200, [{ ...edited, ...totals(edited.items), id: 1, source: 'ai' }])
  await alice
    .patch('/api/meals/1')
    .send({ ...saved, items: [] })
    .expect(400)
  response = { ...ESTIMATE, items: [{ ...EGG, amount: -1 }] }
  await estimate().expect(502, { code: 'estimateFailed' })
  status = 401
  await estimate().expect(422, { code: 'invalidKey' })
  status = 429
  await estimate().expect(429, { code: 'limited' })
  await alice.put(path).send({ key }).expect(204)
  assert.notEqual(db.select().from(API_KEYS).get()!.encrypted, stored.encrypted)
  await alice.delete(path).send({}).expect(204)
  await estimate().expect(400)
})
