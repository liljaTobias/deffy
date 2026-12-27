import assert from 'node:assert/strict'
import test from 'node:test'

import {
  LIBRARY_INPUT,
  parseIngredient,
  parseQuantity,
  portion,
  RECIPE,
  scaleRecipe,
} from './library'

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

test('keeps household quantities and fractions separate from the nutrition basis', () => {
  assert.deepEqual(parseIngredient('1 1/2 dl grädde'), {
    weight: 1.5,
    quantityText: '1 1/2',
    unit: 'dl',
    name: 'grädde',
  })
  assert.equal(parseQuantity('2½'), 2.5)
  assert.equal(parseQuantity('1/0'), undefined)
  assert.equal(parseQuantity('2-3'), undefined)
  assert.equal(parseQuantity('1,25'), 1.25)
  assert.deepEqual(parseIngredient('8 oz pasta'), { weight: 8, unit: 'oz', name: 'pasta' })
  assert.deepEqual(parseIngredient('2 eggs'), { weight: 2, unit: 'pcs', name: 'eggs' })
  assert.deepEqual(parseIngredient('500g chicken'), { weight: 500, unit: 'g', name: 'chicken' })
  assert.deepEqual(parseIngredient('chicken 1 1/2 kg'), parseIngredient('1 1/2 kg chicken'))
  assert.deepEqual(parseIngredient('mjölk 1½ dl'), parseIngredient('1½ dl mjölk'))
  assert.deepEqual(parseIngredient('chicken 500 g'), parseIngredient('500g chicken'))
  assert.deepEqual(parseIngredient('200 grams chicken breast'), {
    name: 'chicken breast',
    weight: 200,
    unit: 'grams',
  })
  assert.deepEqual(parseIngredient('2 matskedar olja'), {
    name: 'olja',
    weight: 2,
    unit: 'matskedar',
  })
  assert.deepEqual(parseIngredient('Parmesan'), { name: 'Parmesan' })
  const cream = {
    ...MEAL,
    ...parseIngredient('1 1/2 dl grädde'),
    isPer100: true,
    basisUnit: 'ml',
    conversion: 100,
    calories: 160,
  }
  const recipe = { kind: 'recipe', name: 'Soup', ingredients: [cream] }
  assert.equal(portion(RECIPE.parse(recipe), 'whole', 1).calories, 240)
  for (const change of [{ basisUnit: 'g' }, { conversion: 1 }, { weight: 2 }]) {
    assert.equal(
      RECIPE.safeParse({ ...recipe, ingredients: [{ ...cream, ...change }] }).success,
      false,
    )
  }
  for (const originalUrl of ['javascript:alert(1)', 'https://name:password@example.org']) {
    assert.equal(RECIPE.safeParse({ ...recipe, originalUrl }).success, false)
  }
})

test('recalculates the batch, divides servings and doubles without carrying over measured weight', () => {
  const recipe = RECIPE.parse({
    kind: 'recipe',
    name: 'Chicken pasta',
    servings: 4,
    weight: 1150,
    ingredients: [
      { ...MEAL, calories: 1920 },
      { ...MEAL, name: 'Parmesan', weight: 40, isPer100: true, calories: 420, uncertain: true },
    ],
  })
  for (const [grams, kcal] of [
    [40, 522],
    [60, 543],
    [100, 585],
  ]) {
    recipe.ingredients[1].weight = grams
    assert.equal(portion(recipe, 'servings', 1).calories, kcal)
  }
  const doubled = scaleRecipe(recipe, 2)!
  assert.equal(doubled.servings, 8)
  assert.equal(doubled.weight, undefined)
  assert.equal(doubled.ingredients[1].weight, 200)
  assert.deepEqual(portion(doubled, 'servings', 1), portion(recipe, 'servings', 1))
  assert.equal(portion({ ...recipe, servings: 8 }, 'servings', 1).calories, 293)
  assert.equal(scaleRecipe(recipe, 10000), undefined)
})
