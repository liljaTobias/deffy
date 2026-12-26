import { and, desc, eq, sql } from 'drizzle-orm'
import { Router } from 'express'

import { canMeasure, LIBRARY_INPUT, LOG_PORTION, portion } from '../shared/library'
import { NUTRITION } from '../shared/model'
import { ITEMS, LIBRARY, MEALS } from './db'

import type { Store } from './db'

const owned = (userId: number, id: string) =>
  and(eq(LIBRARY.userId, userId), eq(LIBRARY.id, Number(id)))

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
    res
      .status(201)
      .json(db.insert(LIBRARY).values({ userId: res.locals.user.id, input }).returning().get())
  })
  router.put('/:id', (req, res) => {
    const input = LIBRARY_INPUT.parse(req.body)
    const updated = db
      .update(LIBRARY)
      .set({ input, revision: sql`${LIBRARY.revision}+1` })
      .where(owned(res.locals.user.id, req.params.id))
      .returning()
      .get()
    if (!updated) return res.status(404).json({ code: 'notFound' })
    res.json(updated)
  })
  router.delete('/:id', (req, res) => {
    const result = db.delete(LIBRARY).where(owned(res.locals.user.id, req.params.id)).run()
    if (!result.changes) return res.status(404).json({ code: 'notFound' })
    res.sendStatus(204)
  })
  router.post('/:id/log', (req, res) => {
    const { date, time, unit, amount, revision } = LOG_PORTION.parse(req.body)
    const userId = res.locals.user.id
    const filter = owned(userId, req.params.id)
    const row = db.select().from(LIBRARY).where(filter).get()
    if (!row) return res.status(404).json({ code: 'notFound' })
    if (row.revision !== revision) return res.status(409).json({ code: 'changed' })
    if (!canMeasure(row.input, unit) || (unit === 'whole' && amount !== 1)) {
      return res.status(400).json({ code: 'invalid' })
    }
    const nutrition = NUTRITION.parse(portion(row.input, unit, amount))
    const meal = db.transaction(tx => {
      const saved = tx
        .insert(MEALS)
        .values({ userId, name: row.input.name, date, time, source: 'manual' })
        .returning({ id: MEALS.id })
        .get()
      tx.insert(ITEMS)
        .values({ ...nutrition, mealId: saved.id })
        .run()
      tx.update(LIBRARY)
        .set({ uses: row.uses + 1, last: { unit, amount } })
        .where(filter)
        .run()
      return { ...saved, name: row.input.name, date, time, source: 'manual', ...nutrition }
    })
    res.status(201).json(meal)
  })
  return router
}
