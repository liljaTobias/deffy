import { z } from 'zod'

import { totals } from './meals'

export const CREDENTIALS = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(12).max(256),
})
const TARGET = z.number().positive().max(99999.99).nullable()
const GOALS = z.object({
  calories: z.int().positive().max(999999).nullable(),
  protein: TARGET,
  carbs: TARGET,
  fat: TARGET,
})
export type Goals = z.infer<typeof GOALS>
const LOCALE = z.enum(['sv-SE', 'en-GB'])
export const SETTINGS = z
  .strictObject({ locale: LOCALE.optional(), goals: GOALS.optional() })
  .refine(data => data.locale || data.goals)
export type Account = { username: string; locale: z.infer<typeof LOCALE>; goals: Goals }
export const DATE = z.iso.date()
const GRAMS = z.number().min(0).max(99999.99)
export const NUTRITION = z.object({
  calories: z.int().min(0).max(999999),
  protein: GRAMS,
  carbs: GRAMS,
  fat: GRAMS,
})
const FOOD = NUTRITION.extend({
  name: z.string().trim().min(1).max(120),
  amount: z.number().min(0.01).max(99999).multipleOf(0.01),
  unit: z.enum(['g', 'ml']),
  uncertain: z.boolean(),
})
export type Food = z.infer<typeof FOOD>
export const DESCRIPTION = z.string().trim().min(1).max(500)
export const ESTIMATE = z.object({ name: DESCRIPTION, items: z.array(FOOD).min(1).max(20) })
export const MEAL_SOURCES = ['manual', 'ai', 'repeat'] as const
const HEADER = z.object({
  source: z
    .enum(MEAL_SOURCES)
    .optional()
    .transform(value => value ?? null),
  date: DATE,
  name: DESCRIPTION,
  time: z.iso.time({ precision: -1 }),
})
export const MEAL_INPUT = z.union([
  HEADER.extend({ items: ESTIMATE.shape.items }).transform(data => ({
    ...data,
    ...totals(data.items),
  })),
  HEADER.extend({ ...NUTRITION.shape, items: z.never().optional() }),
])
export type Meal = z.infer<typeof MEAL_INPUT> & { id: number }
