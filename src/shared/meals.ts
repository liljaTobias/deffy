import type { Food } from './model'

export const macros = ['protein', 'carbs', 'fat'] as const
type Nutrition = Pick<Food, 'calories' | typeof macros[number]>

export function totals(items: Nutrition[]) {
  const result = { calories: 0, protein: 0, carbs: 0, fat: 0 }
  for (const item of items) {
    result.calories += item.calories
    for (const key of macros) result[key] += item[key]
  }
  for (const key of macros) result[key] = Math.round(result[key] * 100) / 100
  return result
}

export function scale(food: Food, amount: number): Food {
  const ratio = amount / food.amount
  const scaled = { ...food, amount, calories: Math.round(food.calories * ratio) }
  for (const key of macros) scaled[key] = Math.round(food[key] * ratio * 100) / 100
  return scaled
}
