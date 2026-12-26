import assert from 'node:assert/strict'
import test from 'node:test'

import { LIBRARY_INPUT, portion } from './library'

const MEAL = {
  kind: 'meal' as const,
  name: 'Breakfast',
  weight: 320,
  isPer100: false,
  calories: 480,
  protein: 16,
  carbs: 64,
  fat: 8,
}

test('scales both nutrition bases from the original values', () => {
  const label = { ...MEAL, isPer100: true, calories: 150, protein: 5, carbs: 20, fat: 2.5 }
  for (const meal of [MEAL, label]) {
    assert.equal(portion(meal, 'g', 100).calories, 150)
    assert.equal(portion(meal, 'whole', 1).calories, 480)
    assert.deepEqual(portion(meal, 'g', 160), { calories: 240, protein: 8, carbs: 32, fat: 4 })
  }
})

test('rounds label calories without converting through the usual weight', () => {
  const label = { ...MEAL, isPer100: true, weight: 107, calories: 101 }
  assert.equal(portion(label, 'g', 150).calories, 152)
})

test('scales by finished weight or servings and rounds only after summing ingredients', () => {
  const recipe = LIBRARY_INPUT.parse({
    name: 'Chili',
    kind: 'recipe',
    weight: 1200,
    servings: 4,
    ingredients: Array(4).fill(MEAL),
  })
  assert.equal(portion(recipe, 'g', 350).calories, 560)
  assert.equal(portion(recipe, 'servings', 1.5).calories, 720)
  const small = { ...MEAL, weight: 25, isPer100: true, calories: 1 }
  assert.equal(
    portion(LIBRARY_INPUT.parse({ ...recipe, ingredients: [small, small] }), 'whole', 1).calories,
    1,
  )
})
