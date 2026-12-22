import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { openDatabase } from './db'
import { setPassword } from './accounts'
import { createApp } from './api'

const origin = 'http://localhost:3000'
const password = 'only for temporary fixtures'
const empty = { calories: null, protein: null, carbs: null, fat: null }
const goals = { ...empty, calories: 1900, protein: 75.5 }
const meal = { name: 'Ägg', date: '2026-12-22', time: '09:18', calories: 100, protein: 8.5, fat: 6, carbs: 1 }

test('private accounts, persistent sessions and meals, password rotation', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'deffy-'))
  const path = join(dir, 'test.sqlite')
  let db = openDatabase(path)
  t.after(() => {
    db.$client.close()
    rmSync(dir, { recursive: true })
  })
  let app = createApp(db, origin)
  const login = (username: string, secret = password) =>
    request(app).post('/api/auth/login').set('Origin', origin).send({ username, password: secret })
  const list = (session: string, date = meal.date) =>
    request(app).get('/api/meals').query({ date }).set('Cookie', session)
  await setPassword(db, 'create', 'alice', password)
  await setPassword(db, 'create', 'bob', password)
  await request(app).get('/api/meals').expect(401)
  await request(app).post('/api/auth/login').set('Origin', 'https://other.invalid').send({}).expect(403)
  await login('alice', password + '!').expect(401)
  const result = await login('alice').expect(200, { username: 'alice', locale: 'sv-SE', goals: empty })
  const header = result.get('Set-Cookie')![0]
  assert.match(header, /HttpOnly/)
  const alice = header.split(';')[0]
  const bob = (await login('bob').expect(200)).get('Set-Cookie')![0].split(';')[0]
  const save = (data: object) => request(app).post('/api/meals').set('Cookie', alice).set('Origin', origin).send(data)
  await save({ ...meal, date: '2026-02-31' }).expect(400)
  await save({ ...meal, fat: -1 }).expect(400)
  await save({ ...meal, userId: 2 }).expect(201, { ...meal, id: 1 })
  const targets = (data: object) => request(app).put('/api/settings').set('Cookie', alice).set('Origin', origin).send({ goals: data })
  await targets({ ...goals, protein: 0 }).expect(400)
  await targets(goals).expect(200)
  await request(app).put('/api/settings').set('Cookie', alice).set('Origin', origin).send({ locale: 'en-GB' }).expect(200)
  db.$client.close()
  db = openDatabase(path)
  app = createApp(db, origin)
  await list(alice).expect(200, [{ ...meal, id: 1 }])
  await list(alice, '2026-12-21').expect(200, [])
  await list(bob).expect(200, [])
  await request(app).get('/api/auth/me').set('Cookie', alice).expect(200, { username: 'alice', locale: 'en-GB', goals })
  await request(app).get('/api/settings').set('Cookie', bob).expect(200, { username: 'bob', locale: 'sv-SE', goals: empty })
  await targets(empty).expect(200)
  await request(app).get('/api/settings').set('Cookie', alice).expect(200, { username: 'alice', locale: 'en-GB', goals: empty })
  const updated = { ...meal, name: 'Omelett', time: '10:25', protein: 12, calories: 220 }
  const edit = (cookie: string, data: object) => request(app).patch('/api/meals/1').set('Origin', origin).set('Cookie', cookie).send(data)
  const remove = (cookie: string) => request(app).delete('/api/meals/1').set('Origin', origin).set('Cookie', cookie).send({})
  await edit(bob, updated).expect(404)
  await remove(bob).expect(404)
  await edit(alice, { ...updated, calories: -1 }).expect(400)
  await list(alice).expect(200, [{ ...meal, id: 1 }])
  await edit(alice, updated).expect(200, { ...updated, id: 1 })
  await list(alice).expect(200, [{ ...updated, id: 1 }])
  await remove(alice).expect(204)
  await list(alice).expect(200, [])
  assert.equal(db.$client.prepare('SELECT * FROM meal_items').get(), undefined)
  await setPassword(db, 'reset', 'alice', password + ' new')
  await list(alice).expect(401)
  await login('alice').expect(401)
  await login('alice', password + ' new').expect(200)
  await request(app).post('/api/auth/logout').set('Cookie', bob).set('Origin', origin).send({}).expect(204)
  await list(bob).expect(401)
})

test('development proxy preserves the browser origin for login', async t => {
  const { createServer } = await import('vite')
  const { default: config } = await import('../../vite.config')
  const proxy = config.server!.proxy!['/api']
  assert.ok(typeof proxy === 'object')
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  await setPassword(db, 'create', 'alice', password)
  const backend = createApp(db, '').listen(0, '127.0.0.1')
  t.after(() => backend.close())
  await new Promise(resolve => backend.once('listening', resolve))
  const address = backend.address()
  assert.ok(address && typeof address !== 'string')
  const vite = await createServer({
    configFile: false,
    server: {
      middlewareMode: true, hmr: false, watch: null,
      proxy: { '/api': { ...proxy, target: 'http://127.0.0.1:' + address.port } }
    },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const login = (origin: string) => request(vite.middlewares).post('/api/auth/login')
    .set('Host', 'localhost:5173').set('Origin', origin).send({ username: 'alice', password })
  await login('http://localhost:5173').expect(200, { username: 'alice', locale: 'sv-SE', goals: empty })
  await login('https://other.invalid').expect(403)
})
