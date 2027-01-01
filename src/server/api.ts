import cookieParser from 'cookie-parser'
import { and, desc, eq, gt, inArray, lte } from 'drizzle-orm'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { createHash, randomBytes } from 'node:crypto'

import { totals } from '../shared/meals'
import { CREDENTIALS, DATE, MEAL_INPUT, SETTINGS } from '../shared/model'
import { verifyCredentials } from './accounts'
import { aiRoutes } from './ai'
import { GOALS, ITEMS, MEALS, SESSIONS, USERS } from './db'
import { libraryRoutes } from './library'

import type { Food, Meal } from '../shared/model'
import type { Store } from './db'
import type { ErrorRequestHandler } from 'express'

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000

export const authenticatedApi = (
  db: Store,
  publicOrigin: string | undefined,
  accountType: 'regular' | 'admin',
) => {
  const account = ({ id, username, locale }: { id: number; username: string; locale: string }) => {
    if (accountType === 'admin') return { username }
    const targets = db
      .select({
        calories: GOALS.calories,
        protein: GOALS.protein,
        carbs: GOALS.carbs,
        fat: GOALS.fat,
      })
      .from(GOALS)
      .where(eq(GOALS.userId, id))
      .get()
    return {
      username,
      locale,
      goals: targets ?? { calories: null, protein: null, carbs: null, fat: null },
    }
  }

  const origin = publicOrigin && new URL(publicOrigin).origin
  const cookie = {
    httpOnly: true,
    secure: !!origin && origin.startsWith('https:'),
    sameSite: 'lax' as const,
    path: '/api',
  }
  const api = express.Router()
  api.use(
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      if (
        req.method !== 'GET' &&
        (req.get('Origin') !== (origin || 'http://' + req.get('Host')) ||
          !req.is('application/json'))
      ) {
        return res.status(403).json({ code: 'forbidden' })
      }
      next()
    },
    cookieParser(),
    express.json({ limit: '64kb' }),
  )
  if (accountType === 'regular') {
    api.get('/health', (_, res) => res.json({ ok: true }))
  }
  api.post(
    '/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      skipSuccessfulRequests: true,
      message: { code: 'rateLimit' },
    }),
    async (req, res) => {
      const input = CREDENTIALS.safeParse(req.body)
      const user =
        input.success && (await verifyCredentials(db, input.data.username, input.data.password))
      if (!user || user.accountType !== accountType) {
        return res.status(401).json({ code: 'invalidLogin' })
      }
      const token = randomBytes(32).toString('hex')
      const wasCreated = db.transaction(
        tx => {
          // A CLI reset may have happened while Argon2 was verifying the password.
          const current = tx.select().from(USERS).where(eq(USERS.id, user.id)).get()
          if (current?.passwordHash !== user.passwordHash || current.accountType !== accountType) {
            return false
          }
          tx.delete(SESSIONS).where(lte(SESSIONS.expires, Date.now())).run()
          tx.insert(SESSIONS)
            .values({
              userId: user.id,
              tokenHash: digest(token),
              expires: Date.now() + SESSION_LIFETIME_MS,
            })
            .run()
          return true
        },
        { behavior: 'immediate' },
      )
      if (!wasCreated) return res.status(401).json({ code: 'invalidLogin' })
      res.cookie('session', token, { ...cookie, maxAge: SESSION_LIFETIME_MS })
      res.json(account(user))
    },
  )

  api.post('/auth/logout', (req, res) => {
    db.delete(SESSIONS)
      .where(
        and(
          eq(SESSIONS.tokenHash, digest(req.cookies.session || '')),
          inArray(
            SESSIONS.userId,
            db.select({ id: USERS.id }).from(USERS).where(eq(USERS.accountType, accountType)),
          ),
        ),
      )
      .run()
    res.clearCookie('session', cookie).sendStatus(204)
  })
  api.use((req, res, next) => {
    const user = db
      .select({ id: USERS.id, username: USERS.username, locale: USERS.locale })
      .from(SESSIONS)
      .innerJoin(USERS, eq(USERS.id, SESSIONS.userId))
      .where(
        and(
          eq(SESSIONS.tokenHash, digest(req.cookies.session || '')),
          gt(SESSIONS.expires, Date.now()),
          eq(USERS.accountType, accountType),
        ),
      )
      .get()
    if (!user) return res.status(401).json({ code: 'signedOut' })
    res.locals.user = user
    next()
  })
  api.get('/auth/me', (_, res) => res.json(account(res.locals.user)))
  if (accountType === 'regular') {
    api.get('/settings', (_, res) => res.json(account(res.locals.user)))
  }
  return api
}

export const createApp = (db: Store, publicOrigin = process.env.APP_ORIGIN, ai = aiRoutes(db)) => {
  const app = express()
  app.disable('x-powered-by')
  const api = authenticatedApi(db, publicOrigin, 'regular')
  app.use('/api', api)
  api.put('/settings', (req, res) => {
    const data = SETTINGS.parse(req.body)
    const userId = res.locals.user.id
    db.transaction(tx => {
      if (data.locale) {
        tx.update(USERS).set({ locale: data.locale }).where(eq(USERS.id, userId)).run()
      }
      if (data.goals) {
        tx.insert(GOALS)
          .values({ userId, ...data.goals })
          .onConflictDoUpdate({ target: GOALS.userId, set: data.goals })
          .run()
      }
    })
    res.json(data)
  })
  api.use('/library', libraryRoutes(db))
  api.use(ai)
  const listMeals = (userId: number, day?: string) => {
    const owner = eq(MEALS.userId, userId)
    const newest = [desc(MEALS.date), desc(MEALS.time), desc(MEALS.id)]
    const recentIds = db
      .select({ id: MEALS.id })
      .from(MEALS)
      .where(owner)
      .orderBy(...newest)
      .limit(20)
    const rows = db
      .select({ meal: MEALS, item: ITEMS })
      .from(MEALS)
      .innerJoin(ITEMS, eq(MEALS.id, ITEMS.mealId))
      .where(day === undefined ? inArray(MEALS.id, recentIds) : and(owner, eq(MEALS.date, day)))
      .orderBy(...(day === undefined ? newest : [MEALS.time, MEALS.id]), ITEMS.id)
      .all()
    const result = new Map<number, Meal>()
    for (const {
      meal: { id, name, date, time, source },
      item,
    } of rows) {
      const { calories, protein, carbs, fat } = item
      const nutrition = { calories, protein, carbs, fat }
      if (item.name === null) {
        result.set(id, { id, name, date, time, source, ...nutrition })
      } else {
        const foods: Food[] = result.get(id)?.items ?? []
        foods.push({
          ...nutrition,
          name: item.name,
          amount: item.amount!,
          unit: item.unit!,
          uncertain: item.uncertain!,
        })
        result.set(id, { id, name, date, time, source, items: foods, ...totals(foods) })
      }
    }
    return [...result.values()]
  }
  api.get('/meals', (req, res) => {
    res.json(listMeals(res.locals.user.id, DATE.parse(req.query.date)))
  })
  api.get('/meals/recent', (_, res) => {
    res.json(listMeals(res.locals.user.id))
  })
  const ownedMeal = (userId: number, id: string) =>
    and(eq(MEALS.userId, userId), eq(MEALS.id, Number(id)))

  const handleSaveMeal: express.RequestHandler = (req, res) => {
    const data = MEAL_INPUT.parse(req.body)
    const { name, date, time, source, items: foods, ...nutrition } = data
    const userId = res.locals.user.id
    const saved = db.transaction(tx => {
      const row =
        req.method === 'POST'
          ? tx.insert(MEALS).values({ name, date, time, userId, source }).returning().get()
          : tx
              .update(MEALS)
              .set({ name, date, time })
              .where(ownedMeal(userId, String(req.params.id)))
              .returning()
              .get()
      if (!row) return
      if (req.method === 'PATCH') {
        tx.delete(ITEMS).where(eq(ITEMS.mealId, row.id)).run()
      }
      tx.insert(ITEMS)
        .values((foods ?? [nutrition]).map(item => ({ ...item, mealId: row.id })))
        .run()
      return row
    })
    if (!saved) return res.status(404).json({ code: 'notFound' })
    res
      .status(req.method === 'POST' ? 201 : 200)
      .json({ ...data, id: saved.id, source: saved.source })
  }
  api.post('/meals', handleSaveMeal)
  api.patch('/meals/:id', handleSaveMeal)
  api.delete('/meals/:id', (req, res) => {
    const result = db.delete(MEALS).where(ownedMeal(res.locals.user.id, req.params.id)).run()
    if (!result.changes) return res.status(404).json({ code: 'notFound' })
    res.sendStatus(204)
  })
  api.use((_, res) => res.status(404).json({ code: 'notFound' }))
  const handleError: ErrorRequestHandler = (error: unknown, _, res, _next) => {
    const isInvalid =
      typeof error === 'object' &&
      error !== null &&
      (('name' in error && error.name === 'ZodError') ||
        ('status' in error && (error.status === 400 || error.status === 413)))
    res.status(isInvalid ? 400 : 500).json({ code: isInvalid ? 'invalid' : 'failed' })
  }
  app.use(handleError)
  app.use(express.static('dist'))
  return app
}
