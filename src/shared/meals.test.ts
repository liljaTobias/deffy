import assert from 'node:assert/strict'
import test from 'node:test'

import { scale, totals } from './meals'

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
