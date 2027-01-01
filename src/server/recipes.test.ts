import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'

import { portion, RECIPE } from '../shared/library'
import { setPassword } from './accounts'
import { aiRoutes } from './ai'
import { createApp } from './api'
import { openDatabase, USAGE } from './db'

import type { TestContext } from 'node:test'

const ORIGIN = 'http://localhost:3000'
const PAGE = 'https://example.com/recipe'
const fixture = async (t: TestContext, key = 'fake') => {
  const db = openDatabase(':memory:')
  t.after(() => db.$client.close())
  const page = t.mock.fn(async (url: string) => {
    if (url !== PAGE) throw Error('importFailed')
    return { name: 'Min gröt', servings: 2, ingredients: ['2 dl mjölk', '1/2 kg havregryn'] }
  })
  const app = createApp(db, ORIGIN, undefined, aiRoutes(db, key, page))
  const login = async (username: string) => {
    const password = 'local test fixture'
    await setPassword(db, 'create', username, password)
    const agent = request.agent(app).set('Host', 'localhost:3000').set('Origin', ORIGIN)
    await agent.post('/api/auth/login').send({ username, password }).expect(200)
    return agent
  }
  const queue: unknown[] = []
  const prompts: string[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    prompts.push(JSON.parse(String(options.body)).contents[0].parts[0].text)
    const result = queue.shift()
    if (result instanceof Response) return result
    if (result instanceof Error) throw result
    return Response.json({
      candidates: [
        { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(result) }] } },
      ],
      usageMetadata: { promptTokenCount: 84, candidatesTokenCount: 12 },
    })
  })
  const alice = await login('alice')
  const nutrition = (...ingredients: object[]) =>
    alice.post('/api/recipes/nutrition').send({ ingredients }).expect(200)
  const draft = (text: string) => alice.post('/api/recipes/draft').send({ text })
  return {
    alice,
    login,
    queue,
    prompts,
    nutrition,
    draft,
    page,
    usage: () => db.select().from(USAGE).all(),
  }
}
const estimate = (id: number, calories: number, basisUnit = 'g') => ({
  id,
  calories,
  basisUnit,
  conversion: 1,
  protein: 5,
  carbs: 7,
  fat: 2,
})
const suggested = (source: string, name: string, quantity = '40', unit = 'g') => ({
  source,
  name,
  quantity,
  unit,
  uncertain: false,
})

test('batches distinct foods and prefers exact private labels over generic estimates', async t => {
  const { alice, login, nutrition, queue, prompts, usage } = await fixture(t)
  const bob = await login('bob')
  const chicken = { name: '200 g chicken breast' }
  const cream = { name: '1 dl cream' }
  queue.push({ items: [estimate(0, 120), estimate(1, 140, 'ml')] })
  const cold = await nutrition(chicken, { name: '0,5 kg Chicken Breast' }, cream)
  assert.equal(JSON.parse(prompts[0]).length, 2)
  assert.equal(cold.body.ingredients[1].conversion, 1000)
  assert.equal(cold.body.ingredients[2].basisUnit, 'ml')
  await nutrition(chicken, cream)
  assert.equal(prompts.length, 1)
  assert.deepEqual(usage(), [
    { kind: 'nutrition', inputTokens: 84, outputTokens: 12, hits: 0 },
    { kind: 'cache', inputTokens: null, outputTokens: null, hits: 2 },
  ])
  const correction = { ...cold.body.ingredients[0], calories: 111, isEstimated: false }
  const variant = { ...correction, name: 'Private Brand cream 15%', unit: 'ml', basisUnit: 'ml' }
  await alice
    .post('/api/library')
    .send({ kind: 'recipe', name: 'Private', ingredients: [correction, variant] })
    .expect(201)
  const result = await alice.get('/api/ingredients?q=chick').expect(200)
  assert.equal(result.body.length, 1)
  assert.equal(result.body[0].calories, 111)
  const shared = await bob.get('/api/ingredients?q=chick').expect(200)
  assert.equal(shared.body[0].calories, 120)
  assert.equal(shared.body[0].isEstimated, true)
  await bob.get('/api/ingredients?q=priv').expect(200, [])
  queue.push({ items: [estimate(0, 410, 'ml'), estimate(1, 140)] })
  const mixed = await nutrition(
    chicken,
    { name: '2 dl Private Brand cream 40%' },
    { name: '150 g cream' },
  )
  assert.equal(mixed.body.ingredients[0].calories, 111)
  assert.equal(mixed.body.ingredients[1].calories, 410)
  assert.equal(mixed.body.ingredients[2].basisUnit, 'g')
  assert.doesNotMatch(prompts[1], /chicken|15%/)
  await bob.get('/api/ingredients?q=40').expect(200, [])
  assert.doesNotMatch(JSON.stringify(usage()), /Private|cream/i)
})

test('preserves explicit servings, amounts and units, rejects omissions and counts both calls', async t => {
  const { draft, alice, queue, prompts, usage } = await fixture(t)
  await alice.put('/api/settings').send({ locale: 'en-GB' }).expect(200)
  const text = 'Chicken pasta for 4, 500 g chicken, 300 g pasta, 2 dl cream and Parmesan'
  const ingredients = [
    suggested('500 g chicken', 'chicken'),
    suggested('300 g pasta', 'pasta'),
    suggested('2 dl cream', 'cream'),
    suggested('Parmesan', 'Parmesan'),
  ]
  const interpreted = {
    name: 'Chicken pasta',
    hasTooManyIngredients: false,
    servings: 8,
    ingredients,
  }
  queue.push(interpreted, {
    items: [estimate(0, 150), estimate(1, 300), estimate(2, 135, 'ml'), estimate(3, 420)],
  })
  const response = await draft(text).expect(200)
  const recipe = RECIPE.parse(response.body)
  assert.equal(recipe.servings, 4)
  assert.equal(recipe.weight, undefined)
  assert.deepEqual(
    recipe.ingredients.map(row => [row.weight, row.unit, row.uncertain]),
    [
      [500, 'g', false],
      [300, 'g', false],
      [2, 'dl', false],
      [40, 'g', true],
    ],
  )
  assert.equal(portion(recipe, 'servings', 1).calories, 522)
  assert.equal(prompts.length, 2)
  assert.deepEqual(
    usage().map(row => [row.kind, row.inputTokens, row.outputTokens]),
    [
      ['interpret', 84, 12],
      ['nutrition', 84, 12],
    ],
  )
  queue.push(
    { ...interpreted, ingredients: ingredients.slice(0, 3) },
    { ...interpreted, ingredients: [...ingredients, suggested('oil', 'oil')] },
  )
  await draft(text).expect(400, { code: 'estimateFailed' })
  await draft(text).expect(400, { code: 'estimateFailed' })
  await alice.get('/api/library').expect(200, [])
  await alice.get('/api/meals/recent').expect(200, [])
})

test('supports dish suggestions, long Swedish recipes and fractions through 30 rows without truncation', async t => {
  const { draft, queue, prompts } = await fixture(t)
  queue.push(
    {
      name: 'Omelett',
      servings: 1,
      hasTooManyIngredients: false,
      ingredients: [suggested('', 'ägg', '2', 'st')],
    },
    { items: [estimate(0, 140)] },
  )
  const dish = await draft('Omelett').expect(200)
  assert.equal(dish.body.ingredients[0].uncertain, true)
  assert.equal(dish.body.ingredients[0].conversion, 50)
  const ingredients = Array(30).fill(suggested('1/2 dl mjölk', 'mjölk'))
  const text =
    'Gröt, 2 portioner\nIngredienser:\n' +
    '1/2 dl mjölk\n'.repeat(30) +
    'Gör så här:\n' +
    'Koka upp. '.repeat(60)
  queue.push(
    { name: 'Gröt', servings: 2, hasTooManyIngredients: false, ingredients },
    { items: [estimate(0, 45, 'ml')] },
  )
  const batch = await draft(text).expect(200)
  const recipe = RECIPE.parse(batch.body)
  assert.equal(recipe.ingredients.length, 30)
  assert.equal(recipe.ingredients[0].quantityText, '1/2')
  await draft(text.replace('Gör så här:', '2 dl mjölk\nGör så här:')).expect(400, {
    code: 'tooMany',
  })
  await draft('x'.repeat(12001)).expect(400, { code: 'tooLong' })
  assert.equal(prompts.length, 4)
})

test('imports known structured rows without AI and keeps the original private across saves', async t => {
  const { alice, login, draft, page, prompts } = await fixture(t, '')
  const bob = await login('bob')
  const ingredients = ['mjölk', 'havregryn'].map((name, i) => ({
    ...estimate(i, 100),
    name,
    weight: 100,
    unit: i ? 'g' : 'ml',
    basisUnit: i ? 'g' : 'ml',
    isPer100: true,
  }))
  await alice
    .post('/api/library')
    .send({ name: 'Private', kind: 'recipe', ingredients })
    .expect(201)
  await draft('ftp://example.com').expect(400, { code: 'importFailed' })
  await draft('https://invalid.example').expect(400, { code: 'importFailed' })
  const result = await draft(PAGE).expect(200)
  const recipe = RECIPE.parse(result.body)
  assert.equal(recipe.originalUrl, PAGE)
  assert.equal(portion(recipe, 'servings', 1).calories, 350)
  await alice.post('/api/library').send(recipe).expect(201)
  const list = await alice.get('/api/library').expect(200)
  assert.deepEqual(list.body[0].input, recipe)
  await bob.get('/api/library').expect(200, [])
  await bob.get('/api/ingredients?q=mj').expect(200, [])
  assert.equal(page.mock.callCount(), 2)
  const recovery = await draft('Gröt').expect(200)
  assert.equal(recovery.body.error, 'unavailable')
  assert.deepEqual(recovery.body.ingredients, [{ name: 'Gröt', uncertain: true }])
  assert.equal(prompts.length, 0)
})

test('keeps successful rows through malformed batches, timeout, rate limiting and retry', async t => {
  const { alice, queue, nutrition, prompts, usage } = await fixture(t)
  const milk = { name: '100 ml milk' }
  const rice = { name: '100 g dry rice', protein: 12, isPer100: true }
  const cooked = { name: '100 g cooked rice' }
  queue.push(
    { items: [estimate(0, 55, 'ml')] },
    { items: [estimate(0, 350), estimate(1, -1)] },
    new DOMException('timeout', 'TimeoutError'),
    new Response('', { status: 429 }),
    { items: [estimate(0, 120)] },
  )
  await nutrition(milk)
  for (const error of ['estimateFailed', 'timeout', 'limited']) {
    const result = await nutrition(milk, rice, cooked)
    assert.equal(result.body.error, error)
    assert.equal(result.body.ingredients[0].calories, 55)
    assert.equal(result.body.ingredients[1].protein, 12)
    assert.equal(result.body.ingredients[1].calories, 350)
    assert.equal(result.body.ingredients[2].calories, undefined)
  }
  const retry = await nutrition(milk, rice, cooked)
  assert.equal(retry.body.ingredients[1].protein, 12)
  assert.equal(retry.body.ingredients[1].calories, 350)
  assert.equal(retry.body.ingredients[2].calories, 120)
  const personal = retry.body.ingredients[1]
  assert.equal(personal.hasEstimates, true)
  await alice
    .post('/api/library')
    .send({ kind: 'recipe', name: 'Rice', ingredients: [personal] })
    .expect(201)
  const suggestion = await alice.get('/api/ingredients?q=dry').expect(200)
  assert.equal(suggestion.body[0].hasEstimates, true)
  const warm = await nutrition({ name: '200 g dry rice' })
  assert.equal(warm.body.ingredients[0].hasEstimates, true)
  assert.equal(warm.body.ingredients[0].protein, 12)
  assert.equal(prompts.length, 5)
  for (const prompt of prompts.slice(2)) {
    assert.doesNotMatch(prompt, /dry rice|milk/)
  }
  assert.equal(
    usage().filter(row => row.kind === 'nutrition' && row.inputTokens === null).length,
    2,
  )
})

test('keeps later personal corrections when an older recipe is renamed or scaled', async t => {
  const { alice, nutrition, prompts } = await fixture(t)
  const row = {
    ...estimate(0, 110),
    name: 'Chicken breast',
    unit: 'g',
    weight: 500,
    isPer100: true,
  }
  const input = { kind: 'recipe', name: 'Older recipe', ingredients: [row] }
  await alice.post('/api/library').send(input).expect(201)
  await alice
    .post('/api/library')
    .send({ ...input, name: 'Newer', ingredients: [{ ...row, calories: 150 }] })
    .expect(201)
  await alice
    .put('/api/library/1')
    .send({ ...input, name: 'Renamed', ingredients: [{ ...row, weight: 1000 }] })
    .expect(200)
  const known = await nutrition({ name: '100 g chicken breast' })
  assert.equal(known.body.ingredients[0].calories, 150)
  assert.equal(prompts.length, 0)
})

test('accepts preparation notes and keeps the supplied amounts and servings ahead of instructions', async t => {
  const { draft, queue } = await fixture(t)
  const text =
    'Soup, 2 servings\nIngredients\n500 g chicken, diced\nwater 500 ml\nInstructions\nCook for 10 minutes.'
  queue.push(
    {
      name: 'Soup',
      servings: 10,
      hasTooManyIngredients: false,
      ingredients: [
        suggested('500 g chicken, diced', 'chicken'),
        suggested('water 500 ml', 'water'),
      ],
    },
    { items: [estimate(0, 150), estimate(1, 0, 'ml')] },
  )
  const result = await draft(text).expect(200)
  const recipe = RECIPE.parse(result.body)
  assert.equal(recipe.servings, 2)
  assert.equal(recipe.ingredients.length, 2)
  assert.equal(recipe.ingredients[1].weight, 500)
  assert.equal(recipe.ingredients[1].unit, 'ml')
})

test('blocks a duplicate in-flight import and rejects reordered ingredient lines without sending the URL', async t => {
  const { draft, page, queue, prompts } = await fixture(t)
  page.mock.mockImplementationOnce(async () => {
    await draft(PAGE).expect(429, { code: 'limited' })
    return { name: 'Gröt', servings: 2, ingredients: ['2 dl mjölk', 'salt'] }
  })
  queue.push({
    name: 'Gröt',
    servings: 2,
    hasTooManyIngredients: false,
    ingredients: [suggested('salt', 'salt'), suggested('2 dl mjölk', 'mjölk')],
  })
  await draft(PAGE).expect(400, { code: 'importFailed' })
  assert.equal(page.mock.callCount(), 1)
  assert.deepEqual(prompts, ['2 dl mjölk\nsalt'])
})

test('rejects missing counted foods or seasonings and ignores cooking times', async t => {
  const { draft, queue, prompts } = await fixture(t)
  const text =
    'Soup\nIngredients:\n500 g chicken\n2 tomatoes\n1 onion\nSalt\nInstructions:\nSimmer for 10 mins.'
  const ingredients = [
    suggested('500 g chicken', 'chicken'),
    suggested('2 tomatoes', 'tomatoes'),
    suggested('1 onion', 'onion'),
    suggested('Salt', 'Salt'),
  ]
  const result = { name: 'Soup', servings: 0, hasTooManyIngredients: false, ingredients }
  queue.push(
    { ...result, ingredients: ingredients.slice(0, 1) },
    { ...result, ingredients: ingredients.slice(0, 3) },
    result,
    { items: [estimate(0, 100), estimate(1, 20), estimate(2, 30), estimate(3, 0)] },
  )
  await draft(text).expect(400, { code: 'estimateFailed' })
  await draft(text).expect(400, { code: 'estimateFailed' })
  const complete = await draft(text).expect(200)
  assert.equal(complete.body.servings, undefined)
  assert.equal(complete.body.ingredients.length, 4)
  assert.doesNotMatch(prompts[2], /Simmer/)
})

test('keeps reusable generic estimates from mixed batches private and rejects incompatible partial labels', async t => {
  const { alice, login, nutrition, queue, prompts } = await fixture(t)
  const milk = { name: '200 ml milk' }
  queue.push({ items: [estimate(0, 45, 'ml'), estimate(1, 12)] })
  await nutrition(milk, { name: '2 g saffron' })
  const warm = await nutrition(milk)
  assert.equal(warm.body.ingredients[0].isEstimated, true)
  const bob = await login('bob')
  await bob.get('/api/ingredients?q=milk').expect(200, [])
  const mixed = { ...warm.body.ingredients[0], basisUnit: 'g', protein: undefined }
  await alice
    .post('/api/recipes/nutrition')
    .send({ ingredients: [mixed] })
    .expect(400, { code: 'invalid' })
  assert.equal(prompts.length, 1)
})

test('checks lists after titles and counts while keeping headingless instructions out of the yield', async t => {
  const { draft, queue } = await fixture(t)
  const omelette = {
    name: 'Omelette',
    servings: 0,
    hasTooManyIngredients: false,
    ingredients: [suggested('2 eggs', 'eggs')],
  }
  const pasta = {
    ...omelette,
    ingredients: [suggested('300 g pasta', 'pasta'), suggested('parmesan', 'parmesan')],
  }
  queue.push(pasta, omelette, omelette, { items: [estimate(0, 140)] })
  await draft('Chicken pasta for 4: 500 g chicken, 300 g pasta and parmesan').expect(400, {
    code: 'estimateFailed',
  })
  await draft('Omelette\n2 eggs\nsalt\npepper').expect(400, { code: 'estimateFailed' })
  const complete = await draft('Omelette\nIngredients:\n2 eggs\nCook for 10-15 minutes.').expect(
    200,
  )
  assert.equal(complete.body.servings, undefined)
  assert.equal(complete.body.ingredients.length, 1)
})

test('preserves corrected egg conversions when completing partial labels from the provider or cache', async t => {
  const { queue, nutrition, prompts } = await fixture(t)
  const eggs = {
    name: 'eggs',
    weight: 2,
    unit: 'pcs',
    isPer100: true,
    basisUnit: 'g',
    conversion: 65,
    protein: 13,
  }
  queue.push({ items: [estimate(0, 140), estimate(1, 110, 'ml')] })
  for (let i = 0; i < 2; i++) {
    const result = await nutrition(eggs, { ...eggs, basisUnit: 'ml' })
    assert.deepEqual(
      result.body.ingredients.map(({ conversion, protein, basisUnit }: typeof eggs) => [
        conversion,
        protein,
        basisUnit,
      ]),
      [
        [65, 13, 'g'],
        [65, 13, 'ml'],
      ],
    )
  }
  assert.equal(prompts.length, 1)
})

test('retains explicit product details, checks unmeasured lists and ignores numbered steps', async t => {
  const { draft, queue, prompts } = await fixture(t)
  const soup = {
    name: 'Soup',
    servings: 2,
    hasTooManyIngredients: false,
    ingredients: [suggested('carrots', 'carrots')],
  }
  queue.push(
    soup,
    {
      ...soup,
      ingredients: [
        suggested('500 g chicken', 'chicken'),
        suggested('Cream 15%', 'Cream', '2', 'dl'),
      ],
    },
    { items: [estimate(0, 110), estimate(1, 150, 'ml')] },
  )
  const recovered = await draft('Soup with carrots, mushrooms and leeks').expect(200)
  assert.equal(recovered.body.needsReview, true)
  assert.deepEqual(
    recovered.body.ingredients.map((row: { name: string }) => row.name),
    ['Soup', 'carrots', 'mushrooms', 'leeks'],
  )
  const result = await draft(
    'Soup\nIngredients:\n500 g chicken\nCream 15%\n1. Mix well.\nAdd the chicken and cook for 10 minutes.',
  ).expect(200)
  assert.equal(result.body.ingredients[1].name, 'Cream 15%')
  assert.match(prompts[2], /cream 15%/)
})

test('keeps preparation adjectives on separate ingredients and skips preparation headings', async t => {
  const { draft, queue } = await fixture(t)
  const soup = {
    name: 'Soup',
    servings: 1,
    hasTooManyIngredients: false,
    ingredients: [suggested('500 g chicken', 'chicken')],
  }
  const pasta = { ...soup, ingredients: [suggested('300 g pasta', 'pasta')] }
  queue.push(pasta, soup, soup, { items: [estimate(0, 110)] })
  await draft('Pasta for 4, 300 g pasta and grated parmesan').expect(400, {
    code: 'estimateFailed',
  })
  await draft('Soup\nIngredients:\n500 g chicken\nchopped tomatoes\nchopped onions').expect(400, {
    code: 'estimateFailed',
  })
  await draft('Soup\nIngredients:\n500 g chicken\nPreparation\nCook for 10 minutes.').expect(200)
})

test('keeps the ingredient list after preparation time metadata', async t => {
  const { draft, queue, prompts } = await fixture(t)
  const text =
    'Omelette\nPreparation time: 20 min\nServes 4\nIngredients:\n8 eggs\n2 tomatoes\nInstructions:\nCook.'
  const result = { name: 'Omelette', servings: 1, hasTooManyIngredients: false }
  const incomplete = { ...result, ingredients: [suggested('', 'eggs', '2', 'pcs')] }
  queue.push(
    incomplete,
    incomplete,
    incomplete,
    { ...result, ingredients: [suggested('8 eggs', 'eggs'), suggested('2 tomatoes', 'tomatoes')] },
    { items: [estimate(0, 140), { ...estimate(1, 20), conversion: 80 }] },
  )
  await draft(text).expect(400, { code: 'estimateFailed' })
  await draft(text.replace('Preparation time', 'Preparation')).expect(400, {
    code: 'estimateFailed',
  })
  await draft(text.replace('Preparation time', 'Tillagning')).expect(400, {
    code: 'estimateFailed',
  })
  const complete = await draft(text).expect(200)
  for (const prompt of prompts.slice(0, 4)) {
    assert.match(prompt, /8 eggs\n2 tomatoes/)
    assert.doesNotMatch(prompt, /Cook/)
  }
  const recipe = RECIPE.parse(complete.body)
  assert.equal(recipe.servings, 4)
  assert.deepEqual(
    recipe.ingredients.map(row => row.weight),
    [8, 2],
  )
})

test('keeps uniquely identified estimates across omissions and retries only unresolved foods', async t => {
  const { nutrition, queue, prompts, login, alice } = await fixture(t)
  const foods = ['milk', 'saffron', 'butter', 'salt', 'chicken'].map(name => ({
    name: '100 g ' + name,
  }))
  queue.push(
    { items: [estimate(4, 120), estimate(0, 55)] },
    {
      items: [
        { ...estimate(0, 10), id: undefined },
        estimate(1, 710),
        { ...estimate(2, 7), id: '2' },
      ],
    },
    { items: [estimate(0, 310), estimate(1, 5), estimate(1, 500)] },
    { items: [estimate(0, 0)] },
  )
  const first = await nutrition(...foods)
  assert.equal(first.body.error, 'estimateFailed')
  assert.equal(first.body.ingredients[0].calories, 55)
  assert.equal(first.body.ingredients[4].calories, 120)
  const bob = await login('bob')
  await bob.get('/api/ingredients?q=milk').expect(200, [])
  const second = await nutrition(...foods)
  assert.equal(second.body.error, 'estimateFailed')
  assert.doesNotMatch(prompts[1], /milk|chicken/)
  assert.equal(second.body.ingredients[2].calories, 710)
  assert.equal(second.body.ingredients[1].calories, undefined)
  assert.equal(second.body.ingredients[3].calories, undefined)
  await bob.get('/api/ingredients?q=butter').expect(200, [])
  const third = await nutrition(...second.body.ingredients)
  assert.equal(third.body.error, 'estimateFailed')
  assert.doesNotMatch(prompts[2], /milk|chicken|butter/)
  assert.equal(third.body.ingredients[1].calories, 310)
  assert.equal(third.body.ingredients[3].calories, undefined)
  await alice.get('/api/ingredients?q=salt').expect(200, [])
  const last = await nutrition(...third.body.ingredients)
  assert.equal(last.body.error, undefined)
  assert.equal(last.body.ingredients[3].calories, 0)
  assert.deepEqual(JSON.parse(prompts[3]), [{ id: 0, name: 'salt', unit: 'g', basisUnit: 'g' }])
})

test('checks unmeasured ingredients before the first quantity and ignores inline directions', async t => {
  const { draft, queue, prompts } = await fixture(t)
  const soup = {
    name: 'Soup',
    servings: 2,
    hasTooManyIngredients: false,
    ingredients: [suggested('500 g chicken', 'chicken')],
  }
  queue.push(
    soup,
    soup,
    { ...soup, ingredients: [suggested('Soup', 'Soup'), ...soup.ingredients] },
    soup,
    { items: [estimate(0, 110)] },
  )
  await draft('Basil, salt, 500 g chicken').expect(400, { code: 'estimateFailed' })
  await draft('Soup for 4, salt, basil, 500 g chicken').expect(400, { code: 'estimateFailed' })
  await draft('Soup for 4, 500 g chicken').expect(400, { code: 'estimateFailed' })
  const complete = await draft('Soup\n500 g chicken\nInstructions: Cook until done.').expect(200)
  assert.equal(complete.body.ingredients[0].weight, 500)
  assert.doesNotMatch(prompts[3], /Cook until done/)
})

test('preserves the preparation state after a comma as part of the food', async t => {
  const { draft, queue, prompts } = await fixture(t)
  const text = 'Pasta\nIngredients:\n500 g pasta, cooked\n2 dl cream'
  const pasta = { name: 'Pasta', servings: 2, hasTooManyIngredients: false }
  queue.push(
    {
      ...pasta,
      ingredients: [suggested('500 g pasta', 'pasta'), suggested('2 dl cream', 'cream')],
    },
    {
      ...pasta,
      ingredients: [suggested('500 g pasta, cooked', 'pasta'), suggested('2 dl cream', 'cream')],
    },
    { items: [estimate(0, 150), estimate(1, 120, 'ml')] },
  )
  await draft(text).expect(400, { code: 'estimateFailed' })
  const complete = await draft(text).expect(200)
  assert.equal(complete.body.ingredients[0].name, 'pasta, cooked')
  assert.match(prompts[2], /pasta, cooked/)
})

test('checks numbered ingredient lists separately from titles and cooking steps', async t => {
  const { draft, queue, prompts } = await fixture(t)
  for (const [name, heading, chicken, method] of [
    ['Pasta with chicken', 'Ingredients', 'chicken', 'Instructions'],
    ['Pasta med kyckling', 'Ingredienser', 'kyckling', 'Gör så här'],
  ]) {
    const text = `${name}
${heading}:
1. 500 g ${chicken}
2. 300 g pasta
${method}:
1. Cook pasta.`
    const ingredients = [suggested('500 g ' + chicken, chicken), suggested('300 g pasta', 'pasta')]
    const recipe = { name, servings: 4, hasTooManyIngredients: false, ingredients }
    queue.push({ ...recipe, ingredients: ingredients.slice(0, 1) }, recipe, {
      items: [estimate(0, 110), estimate(1, 320)],
    })
    await draft(text).expect(400, { code: 'estimateFailed' })
    const result = await draft(text).expect(200)
    assert.equal(result.body.name, name)
    assert.deepEqual(
      result.body.ingredients.map((row: { weight: number }) => row.weight),
      [500, 300],
    )
    assert.ok(prompts.at(-2)?.startsWith(name))
    assert.doesNotMatch(prompts.at(-2)!, /Cook pasta/)
  }
})

test('keeps written serving counts and unmeasured foods below the title', async t => {
  const { draft, queue } = await fixture(t)
  const ingredients = [
    suggested('salt', 'salt'),
    suggested('basil', 'basil'),
    suggested('500 g chicken', 'chicken'),
  ]
  const soup = { name: 'Soup', servings: 8, hasTooManyIngredients: false, ingredients }
  queue.push(
    { ...soup, ingredients: ingredients.slice(2) },
    soup,
    { items: [estimate(0, 0), estimate(1, 12), estimate(2, 110)] },
    soup,
  )
  const list = '\nsalt\nbasil\n500 g chicken'
  await draft('Soup for 4' + list).expect(400, { code: 'estimateFailed' })
  const complete = await draft('Soup for four' + list).expect(200)
  assert.equal(complete.body.servings, 4)
  assert.equal(complete.body.ingredients.length, 3)
  const swedish = await draft('Soppa för fyra' + list).expect(200)
  assert.equal(swedish.body.servings, 4)
})

test('counts measured foods once when repeated in a title and still requires separate seasonings', async t => {
  const { draft, queue } = await fixture(t)
  for (const [title, chicken, missing] of [
    ['Pasta med kyckling', 'kyckling', 'Pasta med salt'],
    ['Pasta with chicken', 'chicken', 'Pasta with salt'],
  ]) {
    const list = '\n300 g pasta\n500 g ' + chicken
    const recipe = {
      name: title,
      servings: 2,
      hasTooManyIngredients: false,
      ingredients: [suggested('300 g pasta', 'pasta'), suggested('500 g ' + chicken, chicken)],
    }
    queue.push(recipe, recipe, { items: [estimate(0, 320), estimate(1, 110)] })
    await draft(missing + list).expect(400, { code: 'estimateFailed' })
    const result = await draft(title + list).expect(200)
    assert.deepEqual(
      result.body.ingredients.map((row: { weight: number }) => row.weight),
      [300, 500],
    )
  }
})

test('keeps both foods and the requested serving in an unmeasured dish with an addition', async t => {
  const { draft, queue } = await fixture(t)
  for (const [prefix, base, join, addition, oats, water] of [
    ['En portion ', 'havregrynsgröt', ' med ', 'proteinpulver', 'havregryn', 'vatten'],
    ['One serving of ', 'oatmeal', ' with ', 'protein powder', 'oats', 'water'],
  ]) {
    const name = prefix + base + join + addition
    const recipe = { name, servings: 4, hasTooManyIngredients: false }
    const powder = suggested(addition, addition)
    const porridge = suggested(base, base, '200')
    const cooked = [suggested('', oats), suggested(base, water, '150', 'ml')]
    for (const ingredients of [
      [powder],
      [porridge],
      cooked,
      [cooked[0], { ...cooked[1], source: '' }, powder],
      [cooked[0], powder, powder],
      [cooked[0], powder, { ...powder, source: base }],
    ]) {
      queue.push({ ...recipe, ingredients })
      const recovered = await draft(name).expect(200)
      assert.equal(recovered.body.needsReview, true)
      assert.deepEqual(
        recovered.body.ingredients.map((row: { name: string }) => row.name),
        [base, addition],
      )
    }
    for (const ingredients of [
      [porridge, powder],
      [{ ...porridge, source: prefix + base }, powder],
      [...cooked, { ...powder, source: '' }],
      [...cooked, powder],
    ]) {
      queue.push(
        { ...recipe, ingredients },
        {
          items: [
            estimate(0, 100),
            estimate(1, 100, ingredients.length === 3 ? 'ml' : 'g'),
            estimate(2, 100),
          ],
        },
      )
      const { body } = await draft(name).expect(200)
      assert.equal(body.servings, 1)
      assert.deepEqual(
        body.ingredients.map((row: { name: string }) => row.name),
        ingredients.map(item => item.name),
      )
      assert.ok(body.ingredients.every((row: { uncertain: boolean }) => row.uncertain))
    }
  }
})

test('accepts a multilingual dish breakdown without requiring verbatim source text', async t => {
  const { draft, queue } = await fixture(t)
  for (const [text, oats, whey, milk, seeds] of [
    [
      'En portion havregrynsgröt med proteinpulver (vassle) med mjölk och en liten mängd pumpakärnor',
      'havregryn',
      'vassleprotein',
      'mjölk',
      'pumpakärnor',
    ],
    [
      'One serving of oatmeal with protein powder (whey) with milk and a small amount of pumpkin seeds',
      'oats',
      'whey protein',
      'milk',
      'pumpkin seeds',
    ],
    ['One serving of oatmeal: whey, milk and seeds', 'oats', 'whey protein', 'milk', 'seeds'],
    [
      'En portion havregrynsgröt: vassle, mjölk och pumpakärnor',
      'havregryn',
      'vassle',
      'mjölk',
      'pumpakärnor',
    ],
    ['Oatmeal + whey + milk + seeds', 'oats', 'whey protein', 'milk', 'seeds'],
    ['Oatmeal with whey,\nmilk and seeds', 'oats', 'whey protein', 'milk', 'seeds'],
    ['Oatmeal with whey, milk, and some seeds.', 'oats', 'whey protein', 'milk', 'seeds'],
  ]) {
    const names = [oats, whey, milk, seeds]
    queue.push(
      {
        name: 'Oatmeal',
        servings: 1,
        hasTooManyIngredients: false,
        ingredients: names.map((name, i) =>
          suggested(
            i === 1 ? 'protein' : '',
            name,
            ['40', '20', '150', '5'][i],
            i === 2 ? 'ml' : 'g',
          ),
        ),
      },
      { items: names.map((_, i) => estimate(i, 100, i === 2 ? 'ml' : 'g')) },
    )
    const { body } = await draft(text).expect(200)
    assert.equal(body.needsReview, true)
    assert.equal(body.servings, 1)
    assert.deepEqual(
      body.ingredients.map((row: { name: string }) => row.name),
      text.includes('whey') && !text.includes('(whey)') ? [oats, 'whey', milk, seeds] : names,
    )
    assert.equal(body.ingredients[0].weight, 40)
  }
})

test('keeps stated measures and product details in prose despite guessed amounts', async t => {
  const { draft, queue } = await fixture(t)
  queue.push(
    {
      name: 'Gröt',
      servings: 3,
      hasTooManyIngredients: false,
      ingredients: [
        suggested('1 portion gröt', 'gröt', '200'),
        suggested('', 'mjölk', '100', 'g'),
        suggested('', 'kanel', '2'),
      ],
    },
    { items: [estimate(0, 100), estimate(1, 40, 'ml'), estimate(2, 100)] },
  )
  const { body } = await draft('1 portion gröt med 2 dl Arla mjölk 3% och kanel').expect(200)
  assert.equal(body.servings, 1)
  assert.equal(body.ingredients[0].weight, 200)
  assert.equal(body.ingredients[1].name, 'Arla mjölk 3%')
  assert.equal(body.ingredients[1].weight, 2)
  assert.equal(body.ingredients[1].unit, 'dl')
})

test('recovers editable foods without inventing amounts or calling nutrition on failed interpretation', async t => {
  const { draft, queue, prompts } = await fixture(t)
  queue.push({}, new DOMException('timeout', 'TimeoutError'), {
    name: 'Gröt',
    servings: 1,
    hasTooManyIngredients: false,
    ingredients: [suggested('', 'gröt', '?'), suggested('', 'mjölk')],
  })
  for (const [error, weight] of [
    ['estimateFailed', undefined],
    ['timeout', undefined],
    ['estimateFailed', 40],
  ]) {
    const { body } = await draft('En portion gröt med mjölk').expect(200)
    assert.equal(body.error, error)
    assert.equal(body.needsReview, true)
    assert.equal(body.servings, 1)
    assert.equal(body.ingredients[0].name, 'gröt')
    assert.equal(body.ingredients[0].weight, undefined)
    assert.equal(body.ingredients[1].name, 'mjölk')
    assert.equal(body.ingredients[1].weight, weight)
  }
  assert.equal(prompts.length, 3)
})

test('keeps missing additions editable when other suggestions hide an omission', async t => {
  const { draft, queue, nutrition, prompts } = await fixture(t)
  queue.push({
    name: 'Oatmeal',
    servings: 1,
    hasTooManyIngredients: false,
    ingredients: ['oats', 'water', 'whey', 'seeds'].map(name => suggested('', name)),
  })
  const { body } = await draft('Oatmeal with whey, milk and seeds').expect(200)
  assert.equal(body.needsReview, true)
  assert.deepEqual(body.ingredients[2], { name: 'milk', uncertain: true })
  const retry = await nutrition(body.ingredients[2])
  assert.equal(retry.body.ingredients[0].weight, undefined)
  assert.equal(prompts.length, 1)
})

test('normalizes harmless provider spacing and casing without replacing the original measured row', async t => {
  const { draft, queue } = await fixture(t)
  queue.push(
    {
      name: 'Rice',
      servings: 1,
      hasTooManyIngredients: false,
      ingredients: [suggested('200 G cooked rice', 'rice')],
    },
    { items: [estimate(0, 120)] },
  )
  const { body } = await draft('Rice\nIngredients:\n200 g Cooked  rice').expect(200)
  assert.equal(body.ingredients[0].name, 'Cooked  rice')
  assert.equal(body.ingredients[0].weight, 200)
})

test('recovers the base when only the additions were returned and rejects invented foods in a measured list', async t => {
  const { draft, queue } = await fixture(t)
  const recipe = { name: 'Draft', servings: 1, hasTooManyIngredients: false }
  queue.push(
    { ...recipe, ingredients: ['whey', 'milk', 'seeds'].map(name => suggested('', name)) },
    {
      ...recipe,
      ingredients: [
        suggested('500 g chicken', 'chicken'),
        suggested('salt', 'salt'),
        suggested('', 'oil'),
      ],
    },
  )
  const { body } = await draft('Oatmeal with whey, milk and seeds').expect(200)
  assert.equal(body.needsReview, true)
  assert.deepEqual(body.ingredients[0], { name: 'Oatmeal', uncertain: true })
  const soup = await draft('Soup with 500 g chicken and salt').expect(200)
  assert.equal(soup.body.error, 'estimateFailed')
  assert.deepEqual(
    soup.body.ingredients.map((row: { name: string }) => row.name),
    ['Soup', 'chicken', 'salt'],
  )
})

test('uses fractional servings as yield without treating a count or denominator as food', async t => {
  const { draft, queue } = await fixture(t)
  await draft('1 portion').expect(400, { code: 'estimateFailed' })
  for (const [text, servings] of [
    [
      '1/2 portion havregrynsgröt med proteinpulver (vassle) med mjölk och en liten mängd pumpakärnor.',
      0.5,
    ],
    [
      '½ serving of oatmeal with protein powder (whey) with milk and a small amount of pumpkin seeds.',
      0.5,
    ],
    ['1 1/2 servings of oatmeal with whey, milk and pumpkin seeds', 1.5],
    ['1 portion gröt med vassle, mjölk och pumpakärnor', 1],
  ] as const) {
    const names = text.includes('mjölk')
      ? [
          text.includes('portion gröt') ? 'gröt' : 'havregryn',
          text.includes('(vassle)') ? 'vassleprotein' : 'vassle',
          'mjölk',
          'pumpakärnor',
        ]
      : ['oats', 'whey protein', 'milk', 'pumpkin seeds']
    queue.push(
      {
        name: 'Gröt',
        servings: 2,
        hasTooManyIngredients: false,
        ingredients: names.map(name => suggested('', name)),
      },
      { items: names.map((_, i) => estimate(i, 100)) },
    )
    const { body } = await draft(text).expect(200)
    assert.equal(body.servings, servings)
    assert.equal(body.ingredients[0].weight, 40)
  }
})

test('keeps leading and trailing measures on additions without dropping the base', async t => {
  const { draft, queue } = await fixture(t)
  for (const [text, base, addition, weight] of [
    ['One serving of oatmeal with protein powder 25 g', 'oats', 'protein powder', 25],
    ['Oatmeal with 25 g protein powder', 'oats', 'protein powder', 25],
    ['Havregrynsgröt med proteinpulver (vassle) 25 g', 'havregryn', 'vassleprotein', 25],
    ['En portion havregrynsgröt med mjölk och pumpakärnor 10 g', 'havregryn', 'pumpakärnor', 10],
  ] as const) {
    const names = text.includes('mjölk') ? [base, 'mjölk', addition] : [base, addition]
    queue.push(
      {
        name: base,
        servings: 1,
        hasTooManyIngredients: false,
        ingredients: names.map(name => suggested('', name)),
      },
      { items: names.map((_, i) => estimate(i, 100)) },
    )
    const { body } = await draft(text).expect(200)
    assert.equal(body.ingredients[0].name, base)
    assert.equal(body.ingredients.at(-1).weight, weight)
    assert.equal(body.error, undefined)
  }
})

test('recovers unverified bases and additions without estimating unrelated ingredients', async t => {
  const { draft, queue, prompts } = await fixture(t)
  for (const [text, names] of [
    ['Oatmeal', ['oats', 'OATS']],
    ['Oatmeal with 25 g protein powder', ['protein powder']],
    ['Oatmeal with whey, milk and pumpkin seeds', ['oats', 'whey', 'milk', 'pumpkin seeds', 'oil']],
    ['Oatmeal with 25 g protein powder', ['oats', 'protein powder', 'oil']],
    ['En portion havregrynsgröt med proteinpulver', ['vatten', 'proteinpulver']],
    ['En portion havregrynsgröt med proteinpulver', ['proteinpulver', 'proteinpulver']],
    ['Oatmeal with a small amount of pumpkin seeds', ['oats', 'a small banana']],
    ['Oatmeal with a small amount of pumpkin seeds', ['oats', 'sunflower seeds']],
    ['Gröt med lite pumpakärnor', ['gröt', 'lite mjölk']],
    ['En portion havregrynsgröt med proteinpulver', []],
    [
      'En portion havregrynsgröt med proteinpulver (vassle) med mjölk och en liten mängd pumpakärnor',
      [],
    ],
  ] as const) {
    queue.push({
      name: 'Draft',
      servings: 1,
      hasTooManyIngredients: false,
      ingredients: names.map(name => suggested('', name)),
    })
    const { body } = await draft(text).expect(200)
    assert.equal(body.error, 'estimateFailed')
    assert.equal(body.needsReview, true)
    assert.equal(body.ingredients[0].weight, undefined)
    assert.equal(prompts.at(-1), text)
  }
  queue.push({ name: '', servings: 0, hasTooManyIngredients: false, ingredients: [] }, {})
  await draft('Hello').expect(400)
  const { body } = await draft('x'.repeat(121)).expect(200)
  assert.deepEqual(body.ingredients, [{ name: '', uncertain: true }])
})

test('keeps the yield and named ingredients through rewordings and reordered replies', async t => {
  const { draft, queue } = await fixture(t)
  for (const [text, ...names] of [
    ['2 portioner yoghurt med bär och lite honung.', 'yoghurt', 'bär', 'honung'],
    ['2 servings of yoghurt with berries, and a little honey!', 'yoghurt', 'berries', 'honey'],
    ['2 servings of yoghurt + berries + honey', 'yoghurt', 'berries', 'honey'],
  ]) {
    const ingredients = names
      .map((name, i) => suggested(i ? name.toUpperCase() : '', name))
      .reverse()
    queue.push(
      { name: 'Breakfast', servings: 0, hasTooManyIngredients: false, ingredients },
      { items: names.map((_, i) => estimate(i, 100)) },
    )
    const { body } = await draft(text).expect(200)
    assert.equal(body.servings, 2)
    assert.equal(body.error, undefined)
    assert.deepEqual(
      body.ingredients.map((item: { name: string }) => item.name),
      names.reverse(),
    )
  }
})

test('keeps wrapped descriptions and standalone serving counts out of ingredient names', async t => {
  const { draft, queue } = await fixture(t)
  for (const [text, ...names] of [
    [
      'En portion havregrynsgröt med proteinpulver\nmjölk och pumpakärnor',
      'havregryn',
      'proteinpulver',
      'mjölk',
      'pumpakärnor',
    ],
    [
      'Oatmeal with protein powder;\nmilk and pumpkin seeds, one serving',
      'oats',
      'protein powder',
      'milk',
      'pumpkin seeds',
    ],
    [
      'Havregrynsgröt med proteinpulver (vassle) med mjölk och en liten mängd pumpakärnor, 1 portion',
      'havregryn',
      'vassleprotein',
      'mjölk',
      'pumpakärnor',
    ],
    ['Porridge with milk, 1 serving', 'porridge', 'milk'],
    ['Porridge with milk, serves one', 'porridge', 'milk'],
    ['Porridge with milk for one', 'porridge', 'milk'],
    ['Gröt med mjölk för en', 'gröt', 'mjölk'],
    ['Gröt med mjölk, portioner: 1', 'gröt', 'mjölk'],
  ]) {
    queue.push(
      {
        name: names[0],
        servings: 3,
        hasTooManyIngredients: false,
        ingredients: names.map(name => suggested('', name)),
      },
      { items: names.map((_, i) => estimate(i, 100)) },
      new DOMException('timeout', 'TimeoutError'),
    )
    const { body } = await draft(text).expect(200)
    assert.equal(body.error, undefined)
    assert.equal(body.servings, 1)
    assert.deepEqual(
      body.ingredients.map((row: { name: string }) => row.name),
      names,
    )
    const retry = await draft(text).expect(200)
    assert.equal(retry.body.error, 'timeout')
    assert.equal(retry.body.servings, 1)
    assert.equal(retry.body.ingredients.length, names.length)
  }
})

test('requires a food match even when a suggestion repeats the original words in source', async t => {
  const { draft, queue, prompts } = await fixture(t)
  for (const [text, base, name, source] of [
    ['Gröt med mjölk', 'gröt', 'mjölkchoklad', 'mjölk'],
    ['Gröt med pumpakärnor', 'gröt', 'pumpa', ''],
    ['Porridge with a few pumpkin seeds', 'porridge', 'seeds', ''],
    ['Porridge with fruit', 'porridge', 'something else', 'fruit'],
    ['A small bowl of oatmeal with milk', 'small banana', 'milk', 'milk'],
    ['Havregrynsgröt med mjölk', 'vatten', 'mjölk', 'mjölk'],
  ]) {
    queue.push({
      name: 'Draft',
      servings: 1,
      hasTooManyIngredients: false,
      ingredients: [suggested(text, base), suggested(source, name)],
    })
    const { body } = await draft(text).expect(200)
    assert.equal(body.error, 'estimateFailed')
    assert.equal(body.needsReview, true)
    assert.equal(prompts.at(-1), text)
  }
})

test('keeps the full supplied name when a provider echoes a phrase but shortens its label', async t => {
  const { draft, queue, prompts } = await fixture(t)
  for (const [phrase, name, source] of [
    ['en gnutta kanel', 'kanel'],
    ['proteinpulver (vassle)', 'proteinpulver'],
    ['proteinpulver (vassle)', 'proteinpulver', 'proteinpulver'],
    ['Arla mjölk 3%', 'mjölk', 'mjölk'],
    ['protein powder (whey)', 'protein powder', 'protein powder'],
    ['Arla milk 3%', 'milk', 'milk'],
  ]) {
    queue.push(
      {
        name: 'Gröt',
        servings: 1,
        hasTooManyIngredients: false,
        ingredients: [suggested('', 'gröt'), suggested(source ?? phrase, name)],
      },
      { items: [estimate(0, 100), estimate(1, 100)] },
    )
    const { body } = await draft('En portion gröt med ' + phrase).expect(200)
    assert.equal(body.error, undefined)
    assert.equal(body.ingredients[1].name, phrase)
    assert.ok(prompts.at(-1)?.includes(phrase.toLowerCase()))
  }
})

test('rejects duplicate additions created by restoring the supplied label before requesting nutrition', async t => {
  const { draft, queue, prompts } = await fixture(t)
  for (const [base, join, phrase, name] of [
    ['Gröt', ' med ', 'proteinpulver (vassle)', 'proteinpulver'],
    ['Porridge', ' with ', 'protein powder (whey)', 'protein powder'],
  ]) {
    const text = base + join + phrase
    queue.push({
      name: base,
      servings: 1,
      hasTooManyIngredients: false,
      ingredients: [
        suggested(base, base),
        suggested(phrase, name),
        suggested(base, phrase.toUpperCase()),
      ],
    })
    const { body } = await draft(text).expect(200)
    assert.equal(body.error, 'estimateFailed')
    assert.deepEqual(
      body.ingredients.map((row: { name: string }) => row.name),
      [base, phrase],
    )
    assert.equal(prompts.at(-1), text)
  }
})

test('requires a base ingredient even when the provider copies the base into source', async t => {
  const { draft, queue, prompts } = await fixture(t)
  for (const [text, base, replacement, addition] of [
    ['Havregrynsgröt med proteinpulver', 'Havregrynsgröt', 'vatten', 'proteinpulver'],
    ['Oatmeal with protein powder', 'Oatmeal', 'cinnamon', 'protein powder'],
  ]) {
    queue.push({
      name: base,
      servings: 1,
      hasTooManyIngredients: false,
      ingredients: [suggested(base, replacement), suggested(addition, addition)],
    })
    const { body } = await draft(text).expect(200)
    assert.equal(body.error, 'estimateFailed')
    assert.deepEqual(body.ingredients[0], { name: base, uncertain: true })
    assert.equal(prompts.at(-1), text)
  }
})

test('keeps wrapped measured additions attached to the dish when estimates are available or offline', async t => {
  const { draft, queue } = await fixture(t)
  for (const [text, base, addition] of [
    ['En portion havregrynsgröt med\n25 g proteinpulver', 'havregrynsgröt', 'proteinpulver'],
    ['One serving of oatmeal with\n25 g protein powder', 'oatmeal', 'protein powder'],
  ]) {
    queue.push(
      {
        name: base,
        servings: 3,
        hasTooManyIngredients: false,
        ingredients: [suggested(base, base), suggested(addition, addition)],
      },
      { items: [estimate(0, 100), estimate(1, 100)] },
      new Response('', { status: 503 }),
    )
    for (const error of [undefined, 'unavailable']) {
      const result = await draft(text).expect(200)
      assert.equal(result.body.error, error)
      assert.equal(result.body.servings, 1)
      assert.equal(result.body.ingredients[0].name, base)
      assert.equal(result.body.ingredients[1].weight, 25)
      assert.equal(result.body.ingredients[1].name, addition)
    }
  }
})

test('keeps the base when a measured addition starts a new line after an unmeasured addition', async t => {
  const { draft, queue } = await fixture(t)
  for (const [text, base, powder, milk] of [
    [
      'En portion havregrynsgröt med proteinpulver\n200 ml mjölk',
      'havregrynsgröt',
      'proteinpulver',
      'mjölk',
    ],
    [
      'One serving of oatmeal with protein powder\n200 ml milk',
      'oatmeal',
      'protein powder',
      'milk',
    ],
  ]) {
    queue.push(
      {
        name: base,
        servings: 3,
        hasTooManyIngredients: false,
        ingredients: [suggested(base, base), suggested(powder, powder), suggested(milk, milk)],
      },
      { items: [estimate(0, 100), estimate(1, 100), estimate(2, 50, 'ml')] },
      new Response('', { status: 503 }),
    )
    for (const error of [undefined, 'unavailable']) {
      const { body } = await draft(text).expect(200)
      assert.equal(body.error, error)
      assert.equal(body.servings, 1)
      assert.deepEqual(
        body.ingredients.map((row: { name: string }) => row.name),
        [base, powder, milk],
      )
      assert.equal(body.ingredients[2].weight, 200)
      assert.equal(body.ingredients[2].unit, 'ml')
    }
  }
})

test('uses shorter source phrases from one interpretation without losing user qualifiers', async t => {
  const { draft, queue, usage, prompts } = await fixture(t)
  for (const [text, base, milk, seeds] of [
    [
      'One serving of oatmeal with a splash of milk topped with pumpkin seeds',
      'oats',
      'milk',
      'pumpkin seeds',
    ],
    [
      'En portion havregrynsgröt med en skvätt mjölk toppad med pumpakärnor',
      'havregryn',
      'mjölk',
      'pumpakärnor',
    ],
  ]) {
    const ingredients = [
      suggested('', base),
      suggested(milk, milk, '25', 'ml'),
      suggested(seeds, seeds),
    ]
    queue.push(
      { name: base, servings: 3, hasTooManyIngredients: false, ingredients },
      { items: [estimate(0, 100), estimate(1, 50, 'ml'), estimate(2, 200)] },
    )
    const { body } = await draft(text).expect(200)
    assert.equal(body.error, undefined)
    assert.equal(body.servings, 1)
    assert.equal(body.ingredients[1].weight, 25)
    assert.equal(body.ingredients[1].unit, 'ml')
    assert.equal(body.ingredients[1].name, milk)
    assert.equal(prompts.at(-2), text)
  }
  assert.deepEqual(
    usage().map(row => row.kind),
    ['interpret', 'nutrition', 'interpret', 'nutrition'],
  )
})

for (const [text, base, addition, weight, amount, unit] of [
  ['Pasta with 300 g pasta and 500 g chicken', 'pasta', 'chicken', 300, 500, 'g'],
  ['Pasta with chicken, 300 g pasta, 500 g chicken', 'pasta', 'chicken', 300, 500, 'g'],
  ['Havregrynsgröt med 50 g havregryn och 200 ml mjölk', 'havregryn', 'mjölk', 50, 200, 'ml'],
] as const) {
  test('uses measured rows once in ' + text, async t => {
    const { draft, queue } = await fixture(t)
    queue.push(
      {
        name: base,
        servings: 2,
        hasTooManyIngredients: false,
        ingredients: [suggested('', base), suggested('', addition)],
      },
      { items: [estimate(0, 100), estimate(1, 200, unit)] },
      new Response('', { status: 503 }),
    )
    for (const error of [undefined, 'unavailable']) {
      const { body } = await draft(text).expect(200)
      assert.equal(body.error, error)
      if (!error) {
        RECIPE.parse(body)
      }
      assert.deepEqual(
        body.ingredients.map((row: { name: string; weight: number; unit: string }) => [
          row.name,
          row.weight,
          row.unit,
        ]),
        [
          [base, weight, 'g'],
          [addition, amount, unit],
        ],
      )
    }
  })
}
