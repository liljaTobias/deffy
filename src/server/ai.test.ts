import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { z } from 'zod'

import { scale, totals } from '../shared/meals'
import { setPassword } from './accounts'
import { aiRoutes } from './ai'
import { createApp } from './api'
import { openDatabase } from './db'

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

test('shares one server key across accounts and persists only reviewed estimates', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const origin = 'http://localhost:3000'
  const key = 'server-only-key'
  const app = createApp(db, origin, undefined, aiRoutes(db, key))
  const login = async (username: string) => {
    const password = 'local test fixture'
    await setPassword(db, 'create', username, password)
    const agent = request.agent(app).set('Host', 'localhost:3000').set('Origin', origin)
    await agent.post('/api/auth/login').send({ username, password }).expect(200)
    return agent
  }
  const alice = await login('alice')
  const bob = await login('bob')
  const path = '/api/settings/api-key'
  await alice.get(path).expect(404)
  await alice.put(path).send({ key: 'personal' }).expect(404)
  await alice.delete(path).send({}).expect(404)
  const description = 'An egg and milk'
  const estimate = () => alice.post('/api/meals/estimate').send({ description })
  let response: unknown = ESTIMATE
  let status = 200
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.match(
      url,
      /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[^?]+:generateContent$/,
    )
    assert.equal(new Headers(init.headers).get('x-goog-api-key'), key)
    const body: unknown = JSON.parse(String(init.body))
    assert.partialDeepStrictEqual(body, {
      contents: [{ parts: [{ text: description }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: { type: 'object' },
      },
    })
    const { systemInstruction } = z
      .object({ systemInstruction: z.object({ parts: z.array(z.object({ text: z.string() })) }) })
      .parse(body)
    assert.match(systemInstruction.parts[0].text, /in Swedish/)
    const content = { parts: [{ text: JSON.stringify(response) }] }
    return Response.json({ candidates: [{ finishReason: 'STOP', content }] }, { status })
  })
  await estimate().expect(200, ESTIMATE)
  await bob.post('/api/meals/estimate').send({ description }).expect(200, ESTIMATE)
  assert.equal(mock.mock.callCount(), 2)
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
  await estimate().expect(503, { code: 'unavailable' })
  status = 429
  await estimate().expect(429, { code: 'limited' })
})
