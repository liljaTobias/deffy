import { createHash, randomBytes } from 'node:crypto'
import express, { type ErrorRequestHandler } from 'express'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { and, eq, gt, lte } from 'drizzle-orm'
import { aiRoutes } from './ai'
import { credentials, date, mealInput, settings, type Food, type Meal } from '../shared/model'
import { totals } from '../shared/meals'
import { verifyCredentials } from './accounts'
import { goals, items, meals, sessions, users, type Store } from './db'

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const lifetime = 30 * 24 * 60 * 60 * 1000

export function createApp(db: Store, publicOrigin = process.env.APP_ORIGIN, ai = aiRoutes(db)) {
  function account({ id, username, locale }: { id: number, username: string, locale: string }) {
    const targets = db.select({
      calories: goals.calories, protein: goals.protein, carbs: goals.carbs, fat: goals.fat
    }).from(goals).where(eq(goals.userId, id)).get()
    return { username, locale, goals: targets ?? { calories: null, protein: null, carbs: null, fat: null } }
  }

  const app = express()
  const origin = publicOrigin && new URL(publicOrigin).origin
  const cookie = { httpOnly: true, secure: !!origin && origin.startsWith('https:'), sameSite: 'lax' as const, path: '/api' }
  const api = express.Router()
  app.disable('x-powered-by')
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'GET' && (req.get('Origin') !== (origin || 'http://' + req.get('Host')) || !req.is('application/json'))) {
      return res.status(403).json({ code: 'forbidden' })
    }
    next()
  }, cookieParser(), express.json({ limit: '16kb' }))
  api.get('/health', (_, res) => res.json({ ok: true }))
  api.post('/auth/login', rateLimit({
    windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true,
    message: { code: 'rateLimit' }
  }), async (req, res) => {
    const input = credentials.safeParse(req.body)
    const user = input.success && await verifyCredentials(db, input.data.username, input.data.password)
    if (!user) return res.status(401).json({ code: 'invalidLogin' })
    const token = randomBytes(32).toString('hex')
    const created = db.transaction(tx => {
      // A CLI reset may have happened while Argon2 was verifying the password.
      const current = tx.select().from(users).where(eq(users.id, user.id)).get()
      if (current?.passwordHash !== user.passwordHash) return false
      tx.delete(sessions).where(lte(sessions.expires, Date.now())).run()
      tx.insert(sessions).values({ userId: user.id, tokenHash: digest(token), expires: Date.now() + lifetime }).run()
      return true
    }, { behavior: 'immediate' })
    if (!created) return res.status(401).json({ code: 'invalidLogin' })
    res.cookie('session', token, { ...cookie, maxAge: lifetime })
    res.json(account(user))
  })

  api.post('/auth/logout', (req, res) => {
    db.delete(sessions).where(eq(sessions.tokenHash, digest(req.cookies.session || ''))).run()
    res.clearCookie('session', cookie).sendStatus(204)
  })
  api.use((req, res, next) => {
    const user = db.select({ id: users.id, username: users.username, locale: users.locale })
      .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, digest(req.cookies.session || '')), gt(sessions.expires, Date.now()))).get()
    if (!user) return res.status(401).json({ code: 'signedOut' })
    res.locals.user = user
    next()
  })
  api.get(['/auth/me', '/settings'], (_, res) => {
    res.json(account(res.locals.user))
  })
  api.put('/settings', (req, res) => {
    const data = settings.parse(req.body)
    const userId = res.locals.user.id
    db.transaction(tx => {
      if (data.locale) tx.update(users).set({ locale: data.locale }).where(eq(users.id, userId)).run()
      if (data.goals) tx.insert(goals).values({ userId, ...data.goals })
        .onConflictDoUpdate({ target: goals.userId, set: data.goals }).run()
    })
    res.json(data)
  })
  api.use(ai)
  api.get('/meals', (req, res) => {
    const day = date.parse(req.query.date)
    const rows = db.select({ meal: meals, item: items }).from(meals)
      .innerJoin(items, eq(meals.id, items.mealId))
      .where(and(eq(meals.userId, res.locals.user.id), eq(meals.date, day)))
      .orderBy(meals.time, meals.id, items.id).all()
    const result = new Map<number, Meal>()
    for (const { meal: { id, name, date, time }, item } of rows) {
      const { calories, protein, carbs, fat } = item
      const nutrition = { calories, protein, carbs, fat }
      if (item.name === null) {
        result.set(id, { id, name, date, time, ...nutrition })
      } else {
        const foods: Food[] = result.get(id)?.items ?? []
        foods.push({ ...nutrition, name: item.name, amount: item.amount!, unit: item.unit!, uncertain: item.uncertain! })
        result.set(id, { id, name, date, time, items: foods, ...totals(foods) })
      }
    }
    res.json([...result.values()])
  })
  const ownedMeal = (userId: number, id: string) =>
    and(eq(meals.userId, userId), eq(meals.id, Number(id)))

  const saveMeal: express.RequestHandler = (req, res) => {
    const data = mealInput.parse(req.body)
    const { name, date, time, items: foods, ...nutrition } = data
    const userId = res.locals.user.id
    const id = db.transaction(tx => {
      const row = req.method === 'POST'
        ? tx.insert(meals).values({ name, date, time, userId }).returning().get()
        : tx.update(meals).set({ name, date, time }).where(ownedMeal(userId, String(req.params.id))).returning().get()
      if (!row) return
      if (req.method === 'PATCH') tx.delete(items).where(eq(items.mealId, row.id)).run()
      tx.insert(items).values((foods ?? [nutrition]).map(item => ({ ...item, mealId: row.id }))).run()
      return row.id
    })
    if (!id) return res.status(404).json({ code: 'notFound' })
    res.status(req.method === 'POST' ? 201 : 200).json({ id, ...data })
  }
  api.post('/meals', saveMeal)
  api.patch('/meals/:id', saveMeal)
  api.delete('/meals/:id', (req, res) => {
    const result = db.delete(meals).where(ownedMeal(res.locals.user.id, req.params.id)).run()
    if (!result.changes) return res.status(404).json({ code: 'notFound' })
    res.sendStatus(204)
  })
  api.use((_, res) => res.status(404).json({ code: 'notFound' }))
  const onError: ErrorRequestHandler = (error, _, res, _next) => {
    const invalid = error.name === 'ZodError' || error.status === 400 || error.status === 413
    res.status(invalid ? 400 : 500).json({ code: invalid ? 'invalid' : 'failed' })
  }
  app.use(onError)
  app.use(express.static('dist'))
  return app
}
