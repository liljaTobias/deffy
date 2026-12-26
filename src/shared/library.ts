import { z } from 'zod'

import { MACROS } from './meals'
import { DATE, DESCRIPTION, NUTRITION } from './model'

export const AMOUNT = z.number().min(0.01).max(99999).multipleOf(0.01)
const INGREDIENT = NUTRITION.extend({
  name: DESCRIPTION.max(120),
  weight: AMOUNT,
  isPer100: z.boolean(),
})
export const LIBRARY_INPUT = z.discriminatedUnion('kind', [
  INGREDIENT.extend({
    kind: z.literal('meal'),
    name: DESCRIPTION,
    weight: AMOUNT.optional(),
  }).refine(item => !item.isPer100 || item.weight !== undefined),
  z.object({
    kind: z.literal('recipe'),
    name: DESCRIPTION,
    weight: AMOUNT.optional(),
    servings: AMOUNT.optional(),
    ingredients: z.array(INGREDIENT).min(1).max(30),
  }),
])
export type LibraryInput = z.infer<typeof LIBRARY_INPUT>
export const LOG_PORTION = z.object({
  unit: z.enum(['g', 'servings', 'whole']),
  amount: AMOUNT,
  date: DATE,
  time: z.iso.time({ precision: -1 }),
  revision: z.int().positive(),
})
export type Portion = Pick<z.infer<typeof LOG_PORTION>, 'unit' | 'amount'>
export type LibraryItem = {
  id: number
  input: LibraryInput
  uses: number
  last: Portion | null
  revision: number
}

export const canMeasure = (input: LibraryInput, unit: Portion['unit']) => {
  if (unit === 'g') return !!input.weight
  if (unit === 'servings') return input.kind === 'recipe' && !!input.servings
  return input.kind === 'meal' && !input.weight
}

export const portion = (input: LibraryInput, unit: Portion['unit'], amount: number) => {
  const values = { calories: 0, protein: 0, carbs: 0, fat: 0 }
  const keys = ['calories', ...MACROS] as const
  const usesLabel = input.kind === 'meal' && input.isPer100 && unit === 'g'
  const items = input.kind === 'meal' ? [input] : input.ingredients
  for (const item of items) {
    for (const key of keys) {
      values[key] +=
        !usesLabel && item.isPer100 && item.weight ? (item[key] * item.weight) / 100 : item[key]
    }
  }
  let basis = 1
  if (unit === 'g' && input.weight) {
    basis = usesLabel ? 100 : input.weight
  }
  if (unit === 'servings' && input.kind === 'recipe' && input.servings) {
    basis = input.servings
  }
  for (const key of keys) {
    const precision = key === 'calories' ? 1 : 100
    values[key] = Math.round((values[key] * amount * precision) / basis) / precision
  }
  return values
}
