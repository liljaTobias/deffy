import { and, desc, eq, sql } from 'drizzle-orm'
import { Router } from 'express'
import { createHash } from 'node:crypto'
import { z } from 'zod'

import { canMeasure, LIBRARY_INPUT, LOG_PORTION, portion, RECIPE } from '../shared/library'
import { NUTRITION } from '../shared/model'
import { ITEMS, LIBRARY, MEALS } from './db'
import { rememberCorrections } from './ingredients'

import type { LibraryInput, Portion } from '../shared/library'
import type { Store } from './db'

const owned = (userId: number, id: number) => and(eq(LIBRARY.userId, userId), eq(LIBRARY.id, id))

const SAVE_LOG = LOG_PORTION.pick({ date: true, time: true }).extend({
  requestId: z.uuid(),
  id: z.int().positive().optional(),
  input: RECIPE.refine(recipe => !!recipe.servings),
})

type Transaction = Pick<Store, 'select' | 'insert' | 'update'>
const save = (tx: Transaction, userId: number, input: LibraryInput, id?: number) => {
  const previous =
    id === undefined
      ? undefined
      : tx.select({ input: LIBRARY.input }).from(LIBRARY).where(owned(userId, id)).get()
  const row =
    id === undefined
      ? tx.insert(LIBRARY).values({ userId, input }).returning().get()
      : tx
          .update(LIBRARY)
          .set({ input, revision: sql`${LIBRARY.revision}+1` })
          .where(owned(userId, id))
          .returning()
          .get()
  if (row) {
    rememberCorrections(tx, userId, input, previous?.input)
  }
  return row
}

const log = (
  tx: Transaction,
  row: typeof LIBRARY.$inferSelect,
  { unit, amount, date, time }: Portion & { date: string; time: string },
  request?: { requestId: string; requestHash: string },
) => {
  const { userId, input } = row
  const nutrition = NUTRITION.parse(portion(input, unit, amount))
  const meal = { name: input.name, date, time, source: 'manual' as const }
  const { id } = tx
    .insert(MEALS)
    .values({ ...meal, userId, ...request })
    .returning({ id: MEALS.id })
    .get()
  tx.insert(ITEMS)
    .values({ ...nutrition, mealId: id })
    .run()
  tx.update(LIBRARY)
    .set({ uses: sql`${LIBRARY.uses}+1`, last: { unit, amount } })
    .where(owned(userId, row.id))
    .run()
  return { ...meal, id, ...nutrition }
}

export const libraryRoutes = (db: Store) => {
  const router = Router()
  router.get('/', (_, res) => {
    res.json(
      db
        .select()
        .from(LIBRARY)
        .where(eq(LIBRARY.userId, res.locals.user.id))
        .orderBy(desc(LIBRARY.uses), desc(LIBRARY.id))
        .all(),
    )
  })
  router.post('/', (req, res) => {
    const input = LIBRARY_INPUT.parse(req.body)
    const row = db.transaction(tx => save(tx, res.locals.user.id, input))
    res.status(201).json(row)
  })
  router.put('/:id', (req, res) => {
    const input = LIBRARY_INPUT.parse(req.body)
    const updated = db.transaction(tx => save(tx, res.locals.user.id, input, Number(req.params.id)))
    if (!updated) return res.status(404).json({ code: 'notFound' })
    res.json(updated)
  })
  router.delete('/:id', (req, res) => {
    const result = db
      .delete(LIBRARY)
      .where(owned(res.locals.user.id, Number(req.params.id)))
      .run()
    if (!result.changes) return res.status(404).json({ code: 'notFound' })
    res.sendStatus(204)
  })
  router.post('/save-log', (req, res) => {
    const data = SAVE_LOG.parse(req.body)
    const { date, time, input, requestId, id } = data
    const userId = res.locals.user.id
    const requestHash = createHash('sha256').update(JSON.stringify(data)).digest('hex')
    const meal = db.transaction(
      tx => {
        const previous = tx
          .select()
          .from(MEALS)
          .where(and(eq(MEALS.userId, userId), eq(MEALS.requestId, requestId)))
          .get()
        if (previous) {
          if (previous.requestHash !== requestHash) return 'changed'
          return {
            id: previous.id,
            name: input.name,
            date,
            time,
            source: 'manual',
            ...portion(input, 'servings', 1),
          }
        }
        const row = save(tx, userId, input, id)
        if (!row) return
        return log(tx, row, { unit: 'servings', amount: 1, date, time }, { requestId, requestHash })
      },
      { behavior: 'immediate' },
    )
    if (!meal) return res.status(404).json({ code: 'notFound' })
    if (meal === 'changed') return res.status(409).json({ code: 'changed' })
    res.status(201).json(meal)
  })
  router.post('/:id/log', (req, res) => {
    const data = LOG_PORTION.parse(req.body)
    const { unit, amount, revision } = data
    const filter = owned(res.locals.user.id, Number(req.params.id))
    const row = db.select().from(LIBRARY).where(filter).get()
    if (!row) return res.status(404).json({ code: 'notFound' })
    if (row.revision !== revision) return res.status(409).json({ code: 'changed' })
    if (!canMeasure(row.input, unit) || (unit === 'whole' && amount !== 1)) {
      return res.status(400).json({ code: 'invalid' })
    }
    const meal = db.transaction(tx => log(tx, row, data))
    res.status(201).json(meal)
  })
  return router
}
