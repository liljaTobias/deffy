import assert from 'node:assert/strict'
import { test } from 'node:test'

import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen, waitFor } from '@/testDom'

import { MealForm } from './MealForm'
import { RecipeEditor } from './RecipeEditor'

import type { LibraryInput } from '../../../shared/library'

const I18N = initI18n()
const BASE = {
  name: 'Beans',
  weight: 800,
  calories: 240,
  carbs: 30,
  fat: 4,
  protein: 21,
  isPer100: true,
}
const startRecipe = () => {
  render(
    <MealForm
      mode="add"
      date="2025-03-05"
      draft=""
      onDraftChange={() => {}}
      onSave={() => {}}
      isDeleting={false}
      onClose={() => {}}
    />,
  )
  click(I18N.t('library.title'))
  click(I18N.t('library.recipe'))
}

for (const [locale, { editor, recipe, log, ai, error }] of Object.entries({
  'en-GB': en,
  'sv-SE': sv,
})) {
  test(
    locale + ' preserves the other ingredients when removing a row and adding a yield',
    async () => {
      await I18N.changeLanguage(locale)
      const saves: LibraryInput[] = []
      render(
        <RecipeEditor
          date="2026-03-05"
          id={9}
          onLog={() => {}}
          onBack={() => {}}
          onClose={() => {}}
          isBusy={false}
          initial={{ kind: 'recipe', name: 'Chili', ingredients: [BASE] }}
          onRemove={async () => {}}
          onSave={async input => {
            saves.push(input)
          }}
        />,
      )
      screen.getByText(recipe.missing)
      click(editor.add)
      enter(screen.getByLabelText(I18N.t('editor.ingredient', { number: 2 })), 'Peppers')
      click(I18N.t('ai.remove', { name: I18N.t('editor.ingredient', { number: 2 }) }))
      enter(screen.getByLabelText(editor.finished), '1200')
      enter(screen.getByLabelText(editor.servings), '4')
      screen.getByText('480 kcal')
      screen.getByText('160 kcal')
      click(recipe.save)
      assert.deepEqual(saves, [
        { kind: 'recipe', name: 'Chili', weight: 1200, servings: 4, ingredients: [BASE] },
      ])
    },
  )
  test(
    locale +
      ' keeps inline focus, recalculates from the label and retries logging the same serving',
    async context => {
      await I18N.changeLanguage(locale)
      const calls: string[] = []
      const logs: {
        date: string
        requestId: string
        input: { servings: number; ingredients: { weight: number }[] }
      }[] = []
      context.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
        calls.push(path)
        if (path === '/api/library') return Response.json([])
        if (path === '/api/recipes/draft') {
          return Response.json({
            kind: 'recipe',
            name: 'Pasta',
            servings: 4,
            ingredients: [
              BASE,
              {
                ...BASE,
                name: 'Parmesan',
                weight: 40,
                unit: 'g',
                calories: 420,
                isEstimated: true,
                uncertain: true,
              },
            ],
          })
        }
        if (path === '/api/library/save-log') {
          logs.push(JSON.parse(String(request.body)))
          if (logs.length === 1) return Response.json({ code: 'failed' }, { status: 500 })
          return Response.json({ id: 42 })
        }
        throw Error(path)
      })
      startRecipe()
      enter(screen.getByLabelText(recipe.prompt), 'Pasta')
      click(recipe.create)
      await screen.findByText('522 kcal')
      const amount = screen.getByLabelText('Parmesan · ' + ai.portion)
      amount.focus()
      enter(amount, '60')
      screen.getByText('543 kcal')
      enter(amount, '100 g')
      screen.getByText('585 kcal')
      assert.ok(document.activeElement === amount)
      click('Parmesan')
      assert.ok(screen.getByLabelText('Parmesan · ' + ai.portion) === amount)
      screen.getByText(recipe.estimated)
      enter(screen.getByLabelText(editor.servings), '8')
      screen.getByText('293 kcal')
      click(recipe.double)
      screen.getByText('293 kcal')
      assert.deepEqual(calls, ['/api/library', '/api/recipes/draft'])
      click(recipe.log)
      assert.equal((await screen.findByRole('alert')).textContent, error.failed)
      click(recipe.log)
      await waitFor(() => assert.equal(logs.length, 2))
      assert.deepEqual(logs[0], logs[1])
      assert.equal(logs[0].date, '2025-03-05')
      assert.equal(logs[0].input.servings, 16)
      assert.equal(logs[0].input.ingredients[1].weight, 200)
      assert.ok(logs[0].requestId)
    },
  )

  test(
    locale + ' keeps the original text visible while correcting a recovered draft',
    async context => {
      await I18N.changeLanguage(locale)
      const text =
        locale === 'sv-SE'
          ? 'En portion havregrynsgröt med proteinpulver (vassle) med mjölk och en liten mängd pumpakärnor'
          : 'One serving of oatmeal with protein powder (whey), milk and a few pumpkin seeds'
      const name = locale === 'sv-SE' ? 'Pumpakärnor' : 'Pumpkin seeds'
      const requests: unknown[] = []
      context.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
        if (path === '/api/library' && !request.body) return Response.json([])
        if (path === '/api/recipes/draft') {
          return Response.json({
            kind: 'recipe',
            name: 'Oatmeal',
            servings: 1,
            ingredients: [{ name, uncertain: true }],
            needsReview: true,
            error: 'timeout',
          })
        }
        requests.push(JSON.parse(String(request.body)))
        if (path === '/api/recipes/nutrition') {
          return Response.json({ ingredients: [{ ...BASE, name, weight: 10 }] })
        }
        if (path === '/api/library') return Response.json({})
        throw Error(path)
      })
      startRecipe()
      enter(screen.getByLabelText(recipe.prompt), text)
      click(recipe.create)
      await screen.findByText(ai.timeout)
      screen.getByText(recipe.enterAmount)
      assert.equal(screen.getByRole('status').textContent, recipe.review)
      assert.ok(screen.getByText(text).closest('details')?.open)
      click(recipe.fill)
      screen.getByText(recipe.enterAmounts)
      assert.deepEqual(requests, [])
      enter(screen.getByLabelText(name + ' · ' + ai.portion), '10')
      click(recipe.fill)
      await screen.findByText(editor.serving)
      assert.equal(screen.queryByRole('alert'), null)
      click(recipe.double)
      assert.equal(screen.getByRole('status').textContent, recipe.review)
      assert.ok(screen.getByText(text).closest('details')?.open)
      click(recipe.save)
      await waitFor(() => assert.equal(requests.length, 2))
      assert.deepEqual(requests[1], {
        kind: 'recipe',
        name: 'Oatmeal',
        servings: 2,
        ingredients: [{ ...BASE, name, weight: 20 }],
      })
    },
  )

  test(
    locale +
      ' keeps failed imports available and fills only missing ingredients after a private match',
    async context => {
      await I18N.changeLanguage(locale)
      const requests: string[] = []
      const submitted: unknown[] = []
      context.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
        requests.push(path)
        if (path === '/api/library') return Response.json([])
        if (path === '/api/recipes/draft') {
          return Response.json({ code: 'importFailed' }, { status: 400 })
        }
        if (path === '/api/ingredients?q=Be') {
          return Response.json([{ ...BASE, weight: 100, unit: 'g', isEstimated: false }])
        }
        if (path === '/api/recipes/nutrition') {
          submitted.push(JSON.parse(String(request.body)))
          return Response.json({
            ingredients: [
              {
                ...BASE,
                name: 'Oil',
                weight: 1.5,
                unit: 'dl',
                basisUnit: 'ml',
                conversion: 100,
                isEstimated: true,
                calories: 100,
              },
            ],
          })
        }
        throw Error(path)
      })
      startRecipe()
      const prompt = screen.getByLabelText(recipe.prompt) as HTMLTextAreaElement
      enter(prompt, 'x'.repeat(12001))
      click(recipe.create)
      screen.getByText(recipe.tooLong)
      enter(prompt, 'https://example.org/recipe')
      click(recipe.create)
      await screen.findByText(recipe.importFailed)
      assert.equal(prompt.value, 'https://example.org/recipe')
      click(log.manual)
      screen.getByText('https://example.org/recipe')
      enter(screen.getByLabelText(editor.recipe), 'Chili')
      enter(screen.getByLabelText(I18N.t('editor.ingredient', { number: 1 })), '200 g Be')
      await screen.findByText('Beans')
      screen.getByRole('button', { name: /Beans/ }).click()
      await screen.findByText('480 kcal')
      enter(screen.getByLabelText(log.calories), '250')
      screen.getByText('500 kcal')
      click(editor.add)
      enter(screen.getByLabelText(I18N.t('editor.ingredient', { number: 2 })), '1,5 dl Oil')
      click(recipe.fill)
      await screen.findByText('650 kcal')
      assert.deepEqual(submitted, [
        { ingredients: [{ name: 'Oil', weight: 1.5, unit: 'dl', isPer100: false }] },
      ])
      assert.deepEqual(requests, [
        '/api/library',
        '/api/recipes/draft',
        '/api/ingredients?q=Be',
        '/api/recipes/nutrition',
      ])
    },
  )
}

test('keeps label values through incompatible units and converts compatible bases without reinterpreting nutrition', async context => {
  await I18N.changeLanguage('en-GB')
  const rows: unknown[] = []
  context.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    rows.push(JSON.parse(String(request.body)))
    return Response.json({ ingredients: [{ ...BASE, name: 'Chicken breast', weight: 200 }] })
  })
  render(
    <RecipeEditor
      date="2026-03-05"
      id={9}
      onLog={() => {}}
      onBack={() => {}}
      onClose={() => {}}
      isBusy={false}
      initial={{ kind: 'recipe', name: 'Chili', ingredients: [{ ...BASE, isEstimated: true }] }}
      onRemove={async () => {}}
      onSave={async () => {}}
    />,
  )
  click('Beans 800 g')
  const unit = screen.getByLabelText(en.recipe.unit)
  const calories = screen.getByLabelText(en.log.calories) as HTMLInputElement
  enter(unit, 'd')
  enter(unit, 'dl')
  screen.getByText(I18N.t('recipe.unitMismatch', { basis: 'g' }))
  assert.equal(calories.value, '240')
  enter(calories, '')
  click(en.recipe.fill)
  screen.getByText(en.editor.invalid)
  assert.deepEqual(rows, [])
  enter(calories, '240')
  enter(unit, 'g')
  enter(screen.getByLabelText('Beans · ' + en.ai.portion), '400')
  enter(screen.getByLabelText(en.editor.basis), 'amount')
  assert.equal(calories.value, '960')
  const confirm = context.mock.method(window, 'confirm', () => false)
  enter(unit, 'ml')
  assert.equal(confirm.mock.callCount(), 1)
  assert.equal((unit as HTMLInputElement).value, 'g')
  assert.equal(calories.value, '960')
  enter(screen.getByLabelText(en.editor.basis), 'g')
  assert.equal(calories.value, '240')
  enter(calories, '210')
  screen.getByText(new RegExp(en.recipe.mixed))
  enter(screen.getByLabelText('Ingredient 1'), '200 g Chicken breast')
  click(en.recipe.fill)
  await screen.findByText('480 kcal')
  assert.deepEqual(rows, [
    { ingredients: [{ name: 'Chicken breast', unit: 'g', weight: 200, isPer100: false }] },
  ])
})
