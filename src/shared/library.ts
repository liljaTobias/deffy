import { z } from 'zod'

import { MACROS } from './meals'
import { DATE, DESCRIPTION, NUTRITION } from './model'

export const AMOUNT = z.number().min(0.01).max(99999).multipleOf(0.01)
const QUANTITY = z.number().min(0.01).max(99999)
const METRIC_UNITS = new Map([
  ['g', 1],
  ['kg', 1000],
  ['mg', 0.001],
  ['ml', 1],
  ['cl', 10],
  ['dl', 100],
  ['l', 1000],
  ['msk', 15],
  ['tsk', 5],
  ['tbsp', 15],
  ['tsp', 5],
])

export const metricBasis = (unit: string) => {
  const key = unit
    .toLowerCase()
    .replace(/^grams?$/, 'g')
    .replace(/^kilograms?$/, 'kg')
    .replace(/^millilit(?:ers?|res?)$/, 'ml')
    .replace(/^decilit(?:ers?|res?)$/, 'dl')
    .replace(/^lit(?:ers?|res?)$/, 'l')
    .replace(/^(tablespoons?|matskedar|matsked)$/, 'tbsp')
    .replace(/^(teaspoons?|teskedar|tesked)$/, 'tsp')
  const conversion = METRIC_UNITS.get(key)
  if (!conversion) return
  const basisUnit: 'g' | 'ml' = key.endsWith('g') ? 'g' : 'ml'
  return { basisUnit, conversion }
}

export const QUANTITY_TOKEN = /(?:(?:\d+\s+)?\d+\/\d+|\d*\s*[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:[.,]\d+)?)/u
const QUANTITY_PATTERN = new RegExp('^' + QUANTITY_TOKEN.source, 'u')
const TRAILING_AMOUNT = new RegExp(
  '^(.+?\\S|\\S)\\s+(' + QUANTITY_TOKEN.source + ')\\s*(\\p{L}+)$',
  'u',
)

export const parseQuantity = (text: string) => {
  const trimmed = text.trim()
  if (trimmed.match(QUANTITY_PATTERN)?.[0] !== trimmed) return
  const normalized = trimmed
    .replace(/([¼½¾⅓⅔⅛⅜⅝⅞])/u, ' $1')
    .normalize('NFKC')
    .trim()
  const fraction = normalized.match(/^(?:(\d+)\s+)?(\d+)[/⁄](\d+)$/)
  const value = fraction
    ? Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
    : Number(normalized.replace(',', '.'))
  return QUANTITY.safeParse(value).data
}

const FIELDS = NUTRITION.extend({
  name: DESCRIPTION.max(120),
  weight: QUANTITY,
  unit: z.string().trim().min(1).max(30).optional(),
  quantityText: z.string().max(30).optional(),
  isPer100: z.boolean(),
  basisUnit: z.enum(['g', 'ml']).optional(),
  conversion: z.number().positive().max(99999).optional(),
  uncertain: z.boolean().optional(),
  isEstimated: z.boolean().optional(),
  hasEstimates: z.boolean().optional(),
})
export const DRAFT_INGREDIENT = FIELDS.partial()
  .required({ name: true })
  .refine(row => {
    const metric = row.unit && metricBasis(row.unit)
    if (!metric) return true
    return (
      (!row.basisUnit || row.basisUnit === metric.basisUnit) &&
      (!row.conversion || row.conversion === metric.conversion)
    )
  })
export type DraftIngredient = z.infer<typeof DRAFT_INGREDIENT>

export const parseIngredient = (line: string) => {
  const original = line.trim()
  const unmeasured: DraftIngredient = { name: original }
  const trailing = original.match(TRAILING_AMOUNT)
  const name =
    trailing && metricBasis(trailing[3])
      ? [trailing[2], trailing[3], trailing[1]].join(' ')
      : original
  const text = name.match(QUANTITY_PATTERN)?.[0]
  if (!text) return unmeasured
  const weight = parseQuantity(text)
  const rest = name.slice(text.length)
  const parts = rest.trim().match(/^(\S+)\s+(.+)$/)
  const hasUnit =
    parts &&
    (metricBasis(parts[1]) ||
      /^(st|pcs|oz|ounces?|lbs?|pounds?|nävar?|näve|handfuls?|cups?|skivor|skiva|slices?|spoonfuls?)$/i.test(
        parts[1],
      ))
  if (!weight || !rest.trim() || (!hasUnit && !/^\s+\p{L}/u.test(rest))) return unmeasured
  return {
    name: hasUnit ? parts[2] : rest.trim(),
    weight,
    unit: hasUnit ? parts[1] : 'pcs',
    ...(!/^[\d.,]+$/.test(text) && { quantityText: text }),
  }
}

export const normalizeIngredient = (row: DraftIngredient) =>
  row.weight ? { ...row, unit: row.unit ?? 'g' } : { ...row, ...parseIngredient(row.name) }

export const INGREDIENT = FIELDS.refine(item => {
  if (item.quantityText !== undefined && parseQuantity(item.quantityText) !== item.weight) {
    return false
  }
  if (!item.isPer100) return !item.basisUnit && !item.conversion
  const unit = item.unit ?? 'g'
  const metric = metricBasis(unit)
  if (!metric) return !!item.conversion && !!item.basisUnit
  return (
    (item.basisUnit ?? unit.toLowerCase()) === metric.basisUnit &&
    (item.conversion ?? 1) === metric.conversion
  )
})
export type Ingredient = z.infer<typeof INGREDIENT>

export const RECIPE = z.object({
  kind: z.literal('recipe'),
  name: DESCRIPTION,
  weight: AMOUNT.optional(),
  servings: AMOUNT.optional(),
  ingredients: z.array(INGREDIENT).min(1).max(30),
  originalUrl: z
    .string()
    .max(2048)
    .url()
    .refine(value => {
      const url = URL.parse(value)
      return url && /^https?:$/.test(url.protocol) && !url.username && !url.password
    })
    .optional(),
})
export type Recipe = z.infer<typeof RECIPE>
export type RecipeDraft = Omit<Recipe, 'ingredients'> & {
  ingredients: DraftIngredient[]
  needsReview?: boolean
  error?: 'timeout' | 'limited' | 'unavailable' | 'estimateFailed'
}

export const LIBRARY_INPUT = z.discriminatedUnion('kind', [
  NUTRITION.extend({
    kind: z.literal('meal'),
    name: DESCRIPTION,
    weight: AMOUNT.optional(),
    isPer100: z.boolean(),
  }).refine(item => !item.isPer100 || item.weight !== undefined),
  RECIPE,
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
    const conversion = 'conversion' in item ? (item.conversion ?? 1) : 1
    for (const key of keys) {
      values[key] +=
        !usesLabel && item.isPer100 && item.weight
          ? (item[key] * item.weight * conversion) / 100
          : item[key]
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

export const scaleIngredient = (item: Ingredient, weight: number) => {
  const { quantityText: _text, ...next } = item
  next.weight = weight
  if (!item.isPer100) {
    const ratio = weight / item.weight
    next.calories = Math.round(item.calories * ratio)
    for (const key of MACROS) {
      next[key] = Math.round(item[key] * ratio * 100) / 100
    }
  }
  return next
}

export const scaleRecipe = (recipe: Recipe, factor: number) =>
  RECIPE.safeParse({
    ...recipe,
    weight: undefined,
    servings: recipe.servings === undefined ? undefined : recipe.servings * factor,
    ingredients: recipe.ingredients.map(item => scaleIngredient(item, item.weight * factor)),
  }).data
