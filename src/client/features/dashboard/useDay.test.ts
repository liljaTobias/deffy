import assert from 'node:assert/strict'
import test from 'node:test'

import { updateMeals } from './useDay'

test('keeps meals unique and ordered by time then id after adding, editing and deleting', () => {
  const lunch = {
    id: 2,
    source: null,
    date: '2026-01-01',
    time: '12:00',
    name: 'Soup',
    calories: 100,
    protein: 5,
    carbs: 20,
    fat: 0,
  }
  const coffee = { ...lunch, id: 1, name: 'Coffee' }
  const meals = updateMeals([lunch], coffee)
  assert.deepEqual(meals, [coffee, lunch])
  const earlier = { ...lunch, time: '11:00' }
  assert.deepEqual(updateMeals(meals, earlier), [earlier, coffee])
  assert.deepEqual(updateMeals(meals, { deletedId: coffee.id }), [lunch])
})
