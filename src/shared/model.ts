import { z } from 'zod'
import { totals } from './meals'

export const credentials = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(12).max(256)
})
const target = z.number().positive().max(99999.99).nullable()
const goals = z.object({
  calories: z.int().positive().max(999999).nullable(),
  protein: target, carbs: target, fat: target
})
export type Goals = z.infer<typeof goals>
const locale = z.enum(['sv-SE', 'en-GB'])
export const settings = z.strictObject({ locale: locale.optional(), goals: goals.optional() })
  .refine(data => data.locale || data.goals)
export type Account = { username: string, locale: z.infer<typeof locale>, goals: Goals }
export const date = z.iso.date()
const grams = z.number().min(0).max(99999.99)
const nutrition = z.object({
  calories: z.int().min(0).max(999999),
  protein: grams, carbs: grams, fat: grams
})
const food = nutrition.extend({
  name: z.string().trim().min(1).max(120),
  amount: z.number().min(0.01).max(99999).multipleOf(0.01),
  unit: z.enum(['g', 'ml']),
  uncertain: z.boolean()
})
export type Food = z.infer<typeof food>
export const description = z.string().trim().min(1).max(500)
export const estimate = z.object({ name: description, items: z.array(food).min(1).max(20) })
const header = z.object({ date, name: description, time: z.iso.time({ precision: -1 }) })
export const mealInput = z.union([
  header.extend({ items: estimate.shape.items }).transform(data => ({ ...data, ...totals(data.items) })),
  header.extend({ ...nutrition.shape, items: z.never().optional() })
])
export type Meal = z.infer<typeof mealInput> & { id: number }
