import assert from 'node:assert/strict'
import test from 'node:test'

import { scale, totals } from './meals'
import { MEAL_INPUT } from './model'

test('preserves units and rounds totals when scaling portions', () => {
  const egg = {
    name: 'Ägg',
    amount: 50,
    unit: 'g' as const,
    uncertain: true,
    calories: 75,
    protein: 6.1,
    carbs: 0.5,
    fat: 5,
  }
  const half = scale(egg, 25)
  assert.deepEqual(half, { ...egg, amount: 25, calories: 38, protein: 3.05, carbs: 0.25, fat: 2.5 })
  assert.deepEqual(totals([half, egg]), { calories: 113, protein: 9.15, carbs: 0.75, fat: 7.5 })
})

test('returns zero for every nutrient in an empty log', () => {
  assert.deepEqual(totals([]), { calories: 0, protein: 0, carbs: 0, fat: 0 })
})

test('counts a manual meal and each food in a reviewed meal once', () => {
  const date = '2026-01-01'
  const manual = MEAL_INPUT.parse({
    date,
    time: '08:00',
    source: 'manual',
    name: 'Yogurt',
    calories: 90,
    protein: 5.1,
    carbs: 10,
    fat: 3,
  })
  const reviewed = MEAL_INPUT.parse({
    date,
    time: '12:00',
    source: 'ai',
    name: 'Egg on toast',
    items: [
      {
        name: 'Egg',
        amount: 50,
        unit: 'g',
        uncertain: false,
        calories: 75,
        protein: 6.1,
        carbs: 0.5,
        fat: 5,
      },
      {
        name: 'Toast',
        amount: 35,
        unit: 'g',
        uncertain: false,
        calories: 95,
        protein: 3.2,
        carbs: 18.25,
        fat: 1.1,
      },
    ],
  })
  assert.deepEqual(totals([manual, reviewed]), {
    calories: 260,
    protein: 14.4,
    carbs: 28.75,
    fat: 9.1,
  })
})
