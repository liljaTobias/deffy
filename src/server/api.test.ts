import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import request from 'supertest'

import { setPassword } from './accounts'
import { createApp } from './api'
import { openDatabase, USAGE, USERS } from './db'

const ORIGIN = 'http://localhost:3000'
const journalRequest = (app: ReturnType<typeof createApp>) =>
  request.agent(app).set('Host', new URL(ORIGIN).host)
const PASSWORD = 'only for temporary fixtures'
const EMPTY_GOALS = { calories: null, protein: null, carbs: null, fat: null }
const GOALS = { ...EMPTY_GOALS, calories: 1900, protein: 75.5 }
const MEAL = {
  source: 'manual',
  name: 'Ägg',
  date: '2026-12-22',
  time: '09:18',
  calories: 100,
  protein: 8.5,
  fat: 6,
  carbs: 1,
}

test('isolates accounts, persists meals and sessions, and revokes sessions on password reset', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'deffy-'))
  const path = join(dir, 'test.sqlite')
  let db = openDatabase(path)
  t.after(() => {
    db.$client.close()
    rmSync(dir, { recursive: true })
  })
  let app = createApp(db, ORIGIN)
  const login = (username: string, secret = PASSWORD) =>
    journalRequest(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ username, password: secret })
  const list = (session: string, date = MEAL.date) =>
    journalRequest(app).get('/api/meals').query({ date }).set('Cookie', session)
  await setPassword(db, 'create', 'alice', PASSWORD)
  await setPassword(db, 'create', 'bob', PASSWORD)
  await journalRequest(app).get('/api/meals').expect(401)
  await journalRequest(app)
    .post('/api/auth/login')
    .set('Origin', 'https://other.invalid')
    .send({})
    .expect(403)
  await login('alice', PASSWORD + '!').expect(401)
  const result = await login('alice').expect(200, {
    username: 'alice',
    locale: 'sv-SE',
    goals: EMPTY_GOALS,
  })
  const header = result.get('Set-Cookie')![0]
  assert.match(header, /HttpOnly/)
  const alice = header.split(';')[0]
  const bob = (await login('bob').expect(200)).get('Set-Cookie')![0].split(';')[0]
  const save = (data: object) =>
    journalRequest(app).post('/api/meals').set('Cookie', alice).set('Origin', ORIGIN).send(data)
  await save({ ...MEAL, date: '2026-02-31' }).expect(400, { code: 'invalid' })
  await save({ ...MEAL, fat: -1 }).expect(400)
  await save({ ...MEAL, source: 'other' }).expect(400)
  await save({ ...MEAL, userId: 2 }).expect(201, { ...MEAL, id: 1 })
  const targets = (data: object) =>
    journalRequest(app)
      .put('/api/settings')
      .set('Cookie', alice)
      .set('Origin', ORIGIN)
      .send({ goals: data })
  await targets({ ...GOALS, protein: 0 }).expect(400)
  await targets(GOALS).expect(200)
  await journalRequest(app)
    .put('/api/settings')
    .set('Cookie', alice)
    .set('Origin', ORIGIN)
    .send({ locale: 'en-GB' })
    .expect(200)
  db.$client.close()
  db = openDatabase(path)
  app = createApp(db, ORIGIN)
  await list(alice).expect(200, [{ ...MEAL, id: 1 }])
  await list(alice, '2026-12-21').expect(200, [])
  await list(bob).expect(200, [])
  await journalRequest(app)
    .get('/api/auth/me')
    .set('Cookie', alice)
    .expect(200, { username: 'alice', locale: 'en-GB', goals: GOALS })
  await journalRequest(app)
    .get('/api/settings')
    .set('Cookie', bob)
    .expect(200, { username: 'bob', locale: 'sv-SE', goals: EMPTY_GOALS })
  await targets(EMPTY_GOALS).expect(200)
  await journalRequest(app)
    .get('/api/settings')
    .set('Cookie', alice)
    .expect(200, { username: 'alice', locale: 'en-GB', goals: EMPTY_GOALS })
  const updated = { ...MEAL, name: 'Omelett', time: '10:25', protein: 12, calories: 220 }
  const edit = (cookie: string, data: object) =>
    journalRequest(app).patch('/api/meals/1').set('Origin', ORIGIN).set('Cookie', cookie).send(data)
  const remove = (cookie: string) =>
    journalRequest(app).delete('/api/meals/1').set('Origin', ORIGIN).set('Cookie', cookie).send({})
  await edit(bob, updated).expect(404)
  await remove(bob).expect(404)
  await edit(alice, { ...updated, calories: -1 }).expect(400)
  await list(alice).expect(200, [{ ...MEAL, id: 1 }])
  await edit(alice, { ...updated, source: 'repeat' }).expect(200, { ...updated, id: 1 })
  await list(alice).expect(200, [{ ...updated, id: 1 }])
  await remove(alice).expect(204)
  await list(alice).expect(200, [])
  assert.equal(db.$client.prepare('SELECT * FROM meal_items').get(), undefined)
  const legacy = { ...MEAL, source: undefined }
  await save(legacy).expect(201, { ...MEAL, id: 2, source: null })
  await save({ ...MEAL, source: 'repeat' }).expect(201, { ...MEAL, id: 3, source: 'repeat' })
  // Recreate a populated version 3 database before reopening it.
  db.$client.exec(
    `DROP TABLE ingredients; DROP TABLE ai_usage; DROP INDEX meal_request;
     ALTER TABLE meals DROP COLUMN requestId; ALTER TABLE meals DROP COLUMN requestHash;
     DROP TABLE library; ALTER TABLE meals DROP COLUMN source;
     ALTER TABLE users DROP COLUMN isDisabled; ALTER TABLE users DROP COLUMN mustChangePassword;
     ALTER TABLE users DROP COLUMN createdAt; ALTER TABLE users DROP COLUMN lastSignInAt;
     ALTER TABLE users DROP COLUMN accountType; PRAGMA user_version = 3`,
  )
  db.$client.close()
  db = openDatabase(path)
  app = createApp(db, ORIGIN)
  assert.equal(db.$client.pragma('user_version', { simple: true }), 8)
  assert.deepEqual(
    db
      .select({
        isDisabled: USERS.isDisabled,
        mustChangePassword: USERS.mustChangePassword,
        createdAt: USERS.createdAt,
        lastSignInAt: USERS.lastSignInAt,
      })
      .from(USERS)
      .get(),
    { isDisabled: false, mustChangePassword: false, createdAt: null, lastSignInAt: null },
  )
  await list(alice).expect(
    200,
    [2, 3].map(id => ({ ...MEAL, id, source: null })),
  )
  await setPassword(db, 'reset', 'alice', PASSWORD + ' new')
  await list(alice).expect(401)
  await login('alice').expect(401)
  await login('alice', PASSWORD + ' new').expect(200)
  await journalRequest(app)
    .post('/api/auth/logout')
    .set('Cookie', bob)
    .set('Origin', ORIGIN)
    .send({})
    .expect(204)
  await list(bob).expect(401)
})

test('requires a separate configured admin host and matches the public port', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  assert.throws(() => createApp(db, ORIGIN, 'http://localhost:5173'), /separate hostname/)
  assert.throws(() => createApp(db, ORIGIN, 'https://admin.deffy.ing/path'), /origin/)
  const app = createApp(db, ORIGIN)
  await request(app).get('/api/health').set('Host', 'localhost:3001').expect(404)
  await request(app).get('/api/admin/auth/me').set('Host', 'admin.localhost:3000').expect(404)
  await journalRequest(app).get('/admin.html').expect(404)
  await journalRequest(app).get('/api/health').expect(200)
})

test('reports only regular account metadata, health and lifetime usage to admins', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  await setPassword(db, 'create-admin', 'operator', PASSWORD)
  const admin = 'http://admin.localhost:3000'
  const client = request.agent(createApp(db, ORIGIN, admin)).set('Host', new URL(admin).host)
  const login = await client
    .post('/api/admin/auth/login')
    .set('Origin', admin)
    .send({ username: 'operator', password: PASSWORD })
    .expect(200)
  const overview = () =>
    client.get('/api/admin/overview').set('Cookie', login.get('Set-Cookie')![0].split(';')[0])
  const health = { application: 'ok', database: 'ok' }
  await overview()
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      ...health,
      users: { count: 0, accounts: [] },
      usage: { inputTokens: 0, outputTokens: 0, cacheHits: 0 },
    })
  db.insert(USERS)
    .values([
      { username: 'bob', passwordHash: 'secret' },
      { username: 'alice', passwordHash: 'secret' },
      { username: 'second-admin', accountType: 'admin', passwordHash: 'secret' },
    ])
    .run()
  db.insert(USAGE)
    .values([
      { kind: 'meal', inputTokens: 30, outputTokens: 7 },
      { kind: 'interpret', inputTokens: 12 },
      { kind: 'nutrition', outputTokens: 5 },
      { kind: 'cache', hits: 3 },
      { kind: 'cache', hits: 6 },
    ])
    .run()
  await overview().expect(200, {
    ...health,
    users: {
      count: 2,
      accounts: ['alice', 'bob'].map(username => ({
        username,
        isDisabled: false,
        createdAt: null,
        lastSignInAt: null,
      })),
    },
    usage: { inputTokens: 42, outputTokens: 12, cacheHits: 9 },
  })
  db.$client.exec('DROP TABLE ai_usage')
  await overview().expect(200, {
    application: 'ok',
    database: 'unavailable',
    users: null,
    usage: null,
  })
})

test('limits management to regular users and requires a one-time password change before granting access', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  await setPassword(db, 'create-admin', 'operator', PASSWORD)
  const admin = 'http://admin.localhost:3000'
  const app = createApp(db, ORIGIN, admin)
  const client = () => request.agent(app).set('Host', new URL(admin).host)
  const operator = await client()
    .post('/api/admin/auth/login')
    .set('Origin', admin)
    .send({ username: 'operator', password: PASSWORD })
    .expect(200)
  const cookie = operator.get('Set-Cookie')![0].split(';')[0]
  const manage = (action: string, username = 'alice') =>
    client()
      .post('/api/admin/users')
      .set('Origin', admin)
      .set('Cookie', cookie)
      .send({ username, action })
      .expect('Cache-Control', 'no-store')
  const overview = async () =>
    (await client().get('/api/admin/overview').set('Cookie', cookie).expect(200)).body.users
      .accounts[0]
  const login = (password: string, newPassword?: string) =>
    journalRequest(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ username: 'alice', password, newPassword })
  const me = (session: string) => journalRequest(app).get('/api/auth/me').set('Cookie', session)
  await client()
    .post('/api/admin/users')
    .set('Origin', admin)
    .send({ action: 'create', username: 'alice' })
    .expect(401)
  await manage('create-admin').expect(400)
  await manage('create', '  ').expect(400)
  await manage('create', 'alice\0hidden').expect(400)
  await manage('create', 'operator').expect(409, { code: 'usernameTaken' })
  for (const action of ['disable', 'enable', 'reset', 'signOut']) {
    await manage(action, 'operator').expect(404)
  }
  const created = await manage('create', ' alice ').expect(200)
  const temporary = created.body.temporaryPassword
  assert.match(temporary, /^[A-Za-z0-9_-]{24}$/)
  await manage('create').expect(409, { code: 'usernameTaken' })
  const challenge = await login(temporary).expect(403, { code: 'passwordChangeRequired' })
  assert.equal(challenge.get('Set-Cookie'), undefined)
  const remaining = challenge.get('X-RateLimit-Remaining')
  assert.ok(remaining)
  await login(temporary).expect(403).expect('X-RateLimit-Remaining', remaining)
  const account = await overview()
  assert.ok(account.createdAt > 0)
  assert.equal(account.lastSignInAt, null)
  await login(temporary, 'short').expect(400, { code: 'invalidPassword' })
  await login(temporary, temporary).expect(400, { code: 'invalidPassword' })
  const attempts = await Promise.all([login(temporary, PASSWORD), login(temporary, PASSWORD)])
  assert.deepEqual(attempts.map(result => result.status).sort(), [200, 401])
  const first = attempts
    .find(result => result.status === 200)!
    .get('Set-Cookie')![0]
    .split(';')[0]
  await me(first).expect(200)
  assert.ok((await overview()).lastSignInAt >= account.createdAt)
  const signIn = async () => (await login(PASSWORD).expect(200)).get('Set-Cookie')![0].split(';')[0]
  const second = await signIn()
  await manage('signOut').expect(200, {})
  await me(first).expect(401)
  await me(second).expect(401)
  const third = await signIn()
  await manage('disable').expect(200, {})
  assert.equal((await overview()).isDisabled, true)
  await login(PASSWORD).expect(401)
  await manage('enable').expect(200, {})
  await me(third).expect(401)
  const fourth = await signIn()
  const reset = await manage('reset').expect(200)
  await me(fourth).expect(401)
  await login(PASSWORD).expect(401)
  await login(reset.body.temporaryPassword).expect(403, { code: 'passwordChangeRequired' })
  await setPassword(db, 'reset', 'alice', PASSWORD)
  await login(PASSWORD).expect(200)
})

test('serves only the browser favicons from public artwork on the admin host', async t => {
  const cwd = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'deffy-'))
  t.after(() => {
    process.chdir(cwd)
    rmSync(dir, { recursive: true })
  })
  cpSync('public', join(dir, 'dist'), { recursive: true })
  process.chdir(dir)
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const app = createApp(db, ORIGIN, 'https://admin.deffy.ing')
  const admin = request.agent(app).set('Host', 'admin.deffy.ing')
  for (const icon of ['/favicon.ico', '/favicon.svg', '/favicon-32x32.png']) {
    await admin
      .get(icon)
      .expect(200)
      .expect('Content-Type', /^image\//)
  }
  await admin.get('/og-image.png').expect(404)
})

test('isolates regular and admin credentials, requests and session revocation', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  await setPassword(db, 'create', 'alice', PASSWORD)
  await assert.rejects(setPassword(db, 'create-admin', 'alice', PASSWORD + '!'), /UNIQUE/)
  await setPassword(db, 'create-admin', 'operator', PASSWORD)
  const regular = 'https://deffy.ing'
  const admin = 'https://admin.deffy.ing'
  const app = createApp(db, regular, admin)
  const client = (origin: string) =>
    request.agent(app).set('Host', new URL(origin).host).set('Origin', origin)
  const auth = (origin: string) => (origin === admin ? '/api/admin/auth' : '/api/auth')
  const login = (origin: string, username: string) =>
    client(origin)
      .post(auth(origin) + '/login')
      .send({ username, password: PASSWORD })
  const me = (origin: string, cookie: string) =>
    client(origin)
      .get(auth(origin) + '/me')
      .set('Cookie', cookie)
  const logout = (origin: string, cookie: string) =>
    client(origin)
      .post(auth(origin) + '/logout')
      .set('Cookie', cookie)
      .send({})
  const session = (header: string) => {
    assert.match(header, /; Secure/)
    assert.match(header, /; HttpOnly/)
    assert.match(header, /; SameSite=Lax/)
    assert.doesNotMatch(header, /Domain=/i)
    return header.split(';')[0]
  }
  await client(admin).get('/index.html').expect(404)
  await client(admin).get('/sw.js').expect(404)
  await client(admin).get('/manifest.webmanifest').expect(404)
  await client(admin).get('/api/admin/auth/me').expect(401)
  await login(regular, 'operator').expect(401)
  await login(admin, 'alice').expect(401)
  const alice = session((await login(regular, 'alice').expect(200)).get('Set-Cookie')![0])
  const signInAdmin = async () => {
    const response = await login(admin, 'operator').expect(200, { username: 'operator' })
    return session(response.get('Set-Cookie')![0])
  }
  const operator = await signInAdmin()
  await client(admin).get('/api/admin/overview').expect(401, { code: 'signedOut' })
  await client(admin)
    .get('/api/admin/overview')
    .set('Cookie', alice)
    .expect(401, { code: 'signedOut' })
  await client(regular).get('/api/admin/overview').set('Cookie', operator).expect(404)
  await me(admin, alice).expect(401)
  await me(regular, operator).expect(401)
  for (const [origin, other, cookie, username] of [
    [regular, admin, alice, 'alice'],
    [admin, regular, operator, 'operator'],
  ]) {
    const path = auth(origin)
    const credentials = { username, password: PASSWORD }
    await client(other)
      .get(path + '/me')
      .set('Cookie', cookie)
      .expect(404)
    await client(other)
      .post(path + '/login')
      .send(credentials)
      .expect(404)
    await client(origin)
      .post(path + '/login')
      .set('Origin', other)
      .send(credentials)
      .expect(403)
    await client(origin)
      .post(path + '/login')
      .send('invalid')
      .expect(403)
    await client(origin)
      .get(path + '/me')
      .set('Host', 'unknown.invalid')
      .set('X-Forwarded-Host', new URL(origin).host)
      .set('Cookie', cookie)
      .expect(404)
    await me(origin, cookie).expect('Cache-Control', 'no-store').expect(200)
  }
  await client(regular).get('/api/meals/recent').set('Cookie', operator).expect(401)
  await client(regular).post('/api/meals').set('Cookie', operator).send(MEAL).expect(401)
  await client(regular)
    .put('/api/settings')
    .set('Cookie', alice)
    .send({ accountType: 'admin', locale: 'en-GB' })
    .expect(400)
  await logout(regular, operator).expect(204)
  await me(admin, operator).expect(200, { username: 'operator' })
  await logout(admin, operator).expect(204)
  await me(admin, operator).expect(401)
  const expired = await signInAdmin()
  db.$client.exec(
    "UPDATE sessions SET expires = 0 WHERE userId IN (SELECT id FROM users WHERE accountType = 'admin')",
  )
  await me(admin, expired).expect(401)
  const reset = await signInAdmin()
  await setPassword(db, 'reset', 'operator', PASSWORD + ' new')
  await me(admin, reset).expect(401)
  await me(regular, alice).expect(200)
  db.$client.exec('UPDATE sessions SET expires = 0')
  await me(regular, alice).expect(401)
})

test('preserves the browser origin for login through the development proxy', async t => {
  const { createServer } = await import('vite')
  const { default: config } = await import('../../vite.config')
  const proxy = config.server!.proxy!['/api']
  assert.ok(typeof proxy === 'object')
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  await setPassword(db, 'create', 'alice', PASSWORD)
  const backend = createApp(db, 'http://localhost:5173', 'http://admin.localhost:5173').listen(
    0,
    '127.0.0.1',
  )
  t.after(() => backend.close())
  await new Promise(resolve => backend.once('listening', resolve))
  const address = backend.address()
  assert.ok(address && typeof address !== 'string')
  const vite = await createServer({
    configFile: false,
    server: {
      middlewareMode: true,
      hmr: false,
      watch: null,
      proxy: { '/api': { ...proxy, target: 'http://127.0.0.1:' + address.port } },
    },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const login = (origin: string) =>
    request(vite.middlewares)
      .post('/api/auth/login')
      .set('Host', 'localhost:5173')
      .set('Origin', origin)
      .send({ username: 'alice', password: PASSWORD })
  await login('http://localhost:5173').expect(200, {
    username: 'alice',
    locale: 'sv-SE',
    goals: EMPTY_GOALS,
  })
  await login('https://other.invalid').expect(403)
})

test('returns the latest 20 complete meals for the session and saves independent historical copies without estimation', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const app = createApp(db, ORIGIN)
  const login = async (username: string) => {
    await setPassword(db, 'create', username, PASSWORD)
    const agent = journalRequest(app).set('Origin', ORIGIN)
    await agent.post('/api/auth/login').send({ username, password: PASSWORD }).expect(200)
    return agent
  }
  const alice = await login('alice')
  const bob = await login('bob')
  const recent = '/api/meals/recent'
  await journalRequest(app).get(recent).expect(401)
  await alice.get(recent).expect(200, [])
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected external request')
  })
  const item = {
    name: 'Milk',
    unit: 'ml',
    amount: 100,
    uncertain: false,
    calories: 50,
    protein: 3,
    carbs: 4,
    fat: 2,
  }
  const breakfast = {
    ...MEAL,
    source: 'ai',
    items: [item, { ...item, name: 'Oats', unit: 'g', uncertain: true }],
    protein: 6,
    carbs: 8,
    fat: 4,
  }
  await alice.post('/api/meals').send(breakfast).expect(201)
  for (let id = 2; id <= 20; id++) {
    await alice
      .post('/api/meals')
      .send({ ...MEAL, time: '10:00' })
      .expect(201)
  }
  const date = '2026-12-20'
  await alice
    .post('/api/meals')
    .send({ ...MEAL, date })
    .expect(201)
  await bob
    .post('/api/meals')
    .send({ ...MEAL, name: 'Private' })
    .expect(201)
  const manual = { ...MEAL, time: '10:00', id: 20 }
  const multi = { ...breakfast, id: 1 }
  await alice
    .get(recent)
    .expect(200, [...Array.from({ length: 19 }, (_, i) => ({ ...manual, id: 20 - i })), multi])
  const copies = [manual, multi].map((meal, i) => ({
    ...meal,
    date,
    time: '12:00',
    source: 'repeat',
    id: 23 + i,
  }))
  for (const copy of copies) {
    const { id: _id, ...input } = copy
    await alice.post('/api/meals').send(input).expect(201, copy)
  }
  await alice
    .get('/api/meals')
    .query({ date })
    .expect(200, [{ ...MEAL, date, id: 21 }, ...copies])
  const originalDay = await alice.get('/api/meals').query({ date: MEAL.date }).expect(200)
  assert.deepEqual(originalDay.body[0], multi)
  assert.deepEqual(originalDay.body.at(-1), manual)
  assert.equal(fetch.mock.callCount(), 0)
})

test('keeps saved recipes private and logs independent portions only with a valid yield', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const app = createApp(db, ORIGIN)
  const alice = journalRequest(app).set('Origin', ORIGIN)
  const bob = journalRequest(app).set('Origin', ORIGIN)
  for (const [username, agent] of [
    ['alice', alice],
    ['bob', bob],
  ] as const) {
    await setPassword(db, 'create', username, PASSWORD)
    await agent.post('/api/auth/login').send({ username, password: PASSWORD }).expect(200)
  }
  const library = '/api/library'
  const item = library + '/1'
  const recipe = {
    kind: 'recipe',
    name: 'Chili',
    ingredients: [{ ...MEAL, weight: 1400, calories: 1920, isPer100: false }],
  }
  const log = { date: '2026-12-21', time: '12:00', unit: 'g', amount: 350, revision: 1 }
  await journalRequest(app).get(library).expect(401)
  await alice
    .post(library)
    .send({ ...recipe, weight: 0 })
    .expect(400)
  await alice
    .post(library)
    .send({ ...recipe, servings: -1 })
    .expect(400)
  await alice.post(library).send(recipe).expect(201)
  await alice.get('/api/meals/recent').expect(200, [])
  await bob.get(library).expect(200, [])
  await bob.put(item).send(recipe).expect(404)
  await bob.delete(item).send({}).expect(404)
  await bob
    .post(item + '/log')
    .send(log)
    .expect(404)
  await alice
    .post(item + '/log')
    .send(log)
    .expect(400)
  await alice
    .put(item)
    .send({ ...recipe, weight: 1200, servings: 4 })
    .expect(200)
  await alice
    .post(item + '/log')
    .send(log)
    .expect(409)
  log.revision = 2
  await alice
    .post(item + '/log')
    .send({ ...log, amount: 0 })
    .expect(400)
  const saved = await alice
    .post(item + '/log')
    .send(log)
    .expect(201)
  assert.equal(saved.body.calories, 560)
  const serving = await alice
    .post(item + '/log')
    .send({ ...log, unit: 'servings', amount: 1.5 })
    .expect(201)
  assert.equal(serving.body.calories, 720)
  const list = await alice.get(library).expect(200)
  assert.equal(list.body[0].uses, 2)
  assert.deepEqual(list.body[0].last, { unit: 'servings', amount: 1.5 })
  await alice.put(item).send(recipe).expect(200)
  await alice.delete(item).send({}).expect(204)
  await alice.get('/api/meals').query({ date: log.date }).expect(200, [saved.body, serving.body])
})

test('saves and logs a serving atomically and replays a lost response only for its owner', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const app = createApp(db, ORIGIN)
  const login = async (username: string) => {
    await setPassword(db, 'create', username, PASSWORD)
    const agent = journalRequest(app).set('Origin', ORIGIN)
    await agent.post('/api/auth/login').send({ username, password: PASSWORD }).expect(200)
    return agent
  }
  const alice = await login('alice')
  const bob = await login('bob')
  const library = '/api/library'
  const saveLog = library + '/save-log'
  const date = '2025-03-01'
  const requestId = crypto.randomUUID()
  const ingredient = {
    name: 'Cream',
    weight: 1.5,
    unit: 'dl',
    basisUnit: 'ml',
    conversion: 100,
    isPer100: true,
    quantityText: '1 1/2',
    calories: 160,
    protein: 2,
    carbs: 4,
    fat: 15,
  }
  const input = {
    kind: 'recipe',
    name: 'Soup',
    servings: 2,
    originalUrl: 'https://example.org/soup',
    ingredients: [ingredient],
  }
  const data = { date, time: '20:15', input, requestId }
  await alice
    .post(saveLog)
    .send({ ...data, input: { ...input, servings: undefined } })
    .expect(400)
  // Exceed the diary limit after inserting the recipe and its private label.
  await alice
    .post(saveLog)
    .send({
      ...data,
      input: { ...input, ingredients: [{ ...ingredient, weight: 99999, quantityText: undefined }] },
    })
    .expect(400)
  await alice.get(library).expect(200, [])
  await alice.get('/api/ingredients?q=cream').expect(200, [])
  const saved = await alice.post(saveLog).send(data).expect(201)
  assert.equal(saved.body.calories, 120)
  assert.equal(saved.body.time, data.time)
  await alice.post(saveLog).send(data).expect(201, saved.body)
  await alice
    .post(saveLog)
    .send({ ...data, time: '20:16' })
    .expect(409)
  await alice.get('/api/meals').query({ date }).expect(200, [saved.body])
  const list = await alice.get(library).expect(200)
  assert.equal(list.body.length, 1)
  assert.deepEqual(list.body[0].input, input)
  assert.equal(list.body[0].uses, 1)
  assert.deepEqual(list.body[0].last, { unit: 'servings', amount: 1 })
  await bob.get(library).expect(200, [])
  await bob
    .post(saveLog)
    .send({ ...data, id: 1 })
    .expect(404)
  await bob.get('/api/meals/recent').expect(200, [])
  const update = {
    ...data,
    id: 1,
    requestId: crypto.randomUUID(),
    input: { ...input, servings: 4 },
  }
  const second = await alice.post(saveLog).send(update).expect(201)
  assert.equal(second.body.calories, 60)
  await alice.post(saveLog).send(update).expect(201, second.body)
  const half = await alice
    .post(library + '/1/log')
    .send({ date, time: '21:00', revision: 2, unit: 'servings', amount: 0.5 })
    .expect(201)
  assert.equal(half.body.calories, 30)
  await alice.get('/api/meals').query({ date }).expect(200, [saved.body, second.body, half.body])
})
