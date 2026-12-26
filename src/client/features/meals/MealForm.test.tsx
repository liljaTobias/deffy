import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Dashboard } from '@/features/dashboard/Dashboard'
import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen, within } from '@/testDom'

import { MEAL_INPUT } from '../../../shared/model'

import type { TestContext } from 'node:test'

const I18N = initI18n()

const DRAFT = 'Soup with bread'
const SOUP = {
  name: 'Soup',
  amount: 100,
  unit: 'ml',
  uncertain: true,
  calories: 80,
  protein: 4,
  carbs: 7,
  fat: 4,
}
const ESTIMATE = {
  name: 'Lunch',
  items: [SOUP, { ...SOUP, name: 'Bread', unit: 'g', uncertain: false }],
}
const GOALS = { calories: null, protein: null, carbs: null, fat: null }

const openDiary = async (t: TestContext, shouldFail = false) => {
  const estimates: unknown[] = []
  const saves: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    if (path === '/api/library' && request.method === 'GET') return Response.json([])
    if (path.startsWith('/api/meals?date=')) {
      return Response.json([
        {
          id: 2,
          date: path.split('=')[1],
          time: '08:00',
          source: 'manual',
          name: 'Milk',
          calories: 60,
          protein: 3,
          carbs: 5,
          fat: 3,
        },
      ])
    }
    const body: unknown = JSON.parse(String(request.body))
    if (path === '/api/library') {
      saves.push(body)
      return Response.json({ id: 1 })
    }
    if (path === '/api/meals/estimate' && request.method === 'POST') {
      estimates.push(body)
      if (shouldFail && estimates.length === 1) {
        return Response.json({ code: 'timeout' }, { status: 504 })
      }
      return Response.json(ESTIMATE)
    }
    if (path === '/api/meals' && request.method === 'POST') {
      saves.push(body)
      return Response.json({ id: 1, ...MEAL_INPUT.parse(body) })
    }
    throw new Error('Unexpected request ' + path)
  })

  render(<Dashboard username="Test" initialGoals={GOALS} onSignOut={() => {}} />)
  await screen.findByRole('button', { name: I18N.t('log.add') })
  assert.equal(screen.queryByRole('textbox'), null)
  return { estimates, saves }
}

const startEstimate = async (t: TestContext, shouldFail = false) => {
  const { estimates, saves } = await openDiary(t, shouldFail)
  click(I18N.t('log.add'))
  click(I18N.t('ai.estimate'))
  const form = within(screen.getByRole('dialog'))
  enter(form.getByLabelText(I18N.t('log.entry')), DRAFT)
  assert.equal(form.queryByLabelText(I18N.t('log.calories')), null)
  click(I18N.t('ai.estimate'))
  if (shouldFail) {
    assert.equal((await form.findByRole('alert')).textContent, I18N.t('ai.timeout'))
    assert.equal(form.getByDisplayValue(DRAFT), form.getByLabelText(I18N.t('log.entry')))
  } else {
    await form.findByText(I18N.t('ai.uncertain'))
  }
  assert.deepEqual(estimates, [{ description: DRAFT }])
  assert.equal(saves.length, 0)
  return { estimates, saves, form }
}

for (const [locale, { log, ai, day }] of Object.entries({ 'en-GB': en, 'sv-SE': sv })) {
  const separator = locale === 'sv-SE' ? ',' : '.'
  test(locale + ' opens manual entry without a description or an estimate', async t => {
    await I18N.changeLanguage(locale)
    const { estimates, saves } = await openDiary(t)
    click(log.add)
    const form = within(screen.getByRole('dialog'))
    assert.equal(form.queryByRole('textbox'), null)
    assert.equal(form.queryByText(log.repeatAction), null)
    click(log.manual)
    screen.getByLabelText(log.name)
    screen.getByLabelText(log.calories)
    assert.equal(screen.queryByText(ai.estimate), null)
    enter(screen.getByLabelText(log.time), '09:45')
    enter(screen.getByLabelText(log.calories), '220')
    enter(screen.getByLabelText(day.protein + ' (g)'), '10' + separator + '5')
    click(log.back)
    screen.getByText(ai.estimate)
    click(log.manual)
    screen.getByDisplayValue('09:45')
    screen.getByDisplayValue('220')
    screen.getByDisplayValue('10' + separator + '5')
    assert.deepEqual(estimates, [])
    assert.deepEqual(saves, [])
  })

  test(locale + ' repeats an expanded meal as an editable copy', async t => {
    await I18N.changeLanguage(locale)
    const { saves } = await openDiary(t)
    const summary = screen.getByText('Milk').closest('summary')
    assert.ok(summary)
    summary.click()
    click(log.repeatAction)
    const form = within(screen.getByRole('dialog'))
    assert.equal(form.getByLabelText(log.name), form.getByDisplayValue('Milk'))
    enter(form.getByLabelText(log.name), 'More milk')
    assert.equal(saves.length, 0)
    click(log.save)
    await screen.findByText('More milk')
    screen.getByText('Milk')
    assert.equal(saves.length, 1)
    assert.partialDeepStrictEqual(saves[0], {
      source: 'repeat',
      name: 'More milk',
      calories: 60,
      protein: 3,
      carbs: 5,
      fat: 3,
    })
  })

  test(
    locale + ' saves the reviewed foods once and updates daily intake after confirmation',
    async t => {
      await I18N.changeLanguage(locale)
      const { saves, form } = await startEstimate(t)
      enter(form.getByLabelText(ai.portion + ' (ml)'), '200' + separator + '5')
      assert.equal(form.queryByText(ai.uncertain), null)
      enter(form.getAllByRole('textbox', { name: day.protein + ' (g)' })[0], '12' + separator + '5')
      click(I18N.t('ai.remove', { name: 'Bread' }))
      form.getByText('160 kcal')
      assert.equal(saves.length, 0)
      click(log.save)
      await screen.findByText('Lunch')
      screen.getByText('Soup · 200' + separator + '5 ml')
      assert.equal(saves.length, 1)
      const saved = MEAL_INPUT.parse(saves[0])
      assert.equal(saved.source, 'ai')
      assert.deepEqual(saved.items, [
        {
          ...SOUP,
          amount: 200.5,
          uncertain: false,
          calories: 160,
          protein: 12.5,
          carbs: 14.04,
          fat: 8.02,
        },
      ])
      within(screen.getByRole('heading', { level: 1 })).getByText('220')
      for (const [label, grams] of [
        [day.protein, '15' + separator + '5'],
        [day.carbs, '19' + separator + '04'],
        [day.fat, '11' + separator + '02'],
      ] as const) {
        const row = screen.getByText(label).parentElement
        assert.ok(row)
        within(row).getByText(grams)
      }
    },
  )

  test(locale + ' retries with the original draft and returns to review', async t => {
    await I18N.changeLanguage(locale)
    const { estimates, saves, form } = await startEstimate(t, true)
    click(log.retry)
    await form.findByText(ai.uncertain)
    assert.deepEqual(estimates, [{ description: DRAFT }, { description: DRAFT }])
    assert.equal(form.queryByRole('alert'), null)
    assert.equal(saves.length, 0)
  })

  test(locale + ' saves the draft manually after an estimate fails', async t => {
    await I18N.changeLanguage(locale)
    const { estimates, saves, form } = await startEstimate(t, true)
    click(log.manual)
    enter(form.getByLabelText(log.calories), '220')
    enter(form.getByLabelText(day.protein + ' (g)'), '10' + separator + '5')
    enter(form.getByLabelText(day.carbs + ' (g)'), '27')
    enter(form.getByLabelText(day.fat + ' (g)'), '8')
    click(log.save)
    await screen.findByText(DRAFT)
    screen.getByText('13' + separator + '5')
    assert.equal(estimates.length, 1)
    assert.equal(saves.length, 1)
    assert.partialDeepStrictEqual(saves[0], {
      name: DRAFT,
      source: 'manual',
      calories: 220,
      protein: 10.5,
      carbs: 27,
      fat: 8,
    })
  })
}

test('saves reviewed nutrition without guessing a weight or requesting another estimate', async t => {
  await I18N.changeLanguage('en-GB')
  const { estimates, form, saves } = await startEstimate(t)
  form.getByText('160 kcal')
  click(en.log.save)
  const summary = (await screen.findByText('Lunch')).closest('summary')
  assert.ok(summary)
  summary.click()
  within(summary.parentElement!).getByRole('button', { name: en.editor.save }).click()
  const editor = within(await screen.findByRole('dialog'))
  editor.getByDisplayValue('160')
  assert.equal((editor.getByLabelText(en.editor.original) as HTMLInputElement).value, '')
  editor.getByRole('button', { name: en.editor.save }).click()
  assert.deepEqual(saves[1], {
    kind: 'meal',
    name: 'Lunch',
    isPer100: false,
    calories: 160,
    protein: 8,
    carbs: 14,
    fat: 8,
  })
  assert.equal(estimates.length, 1)
})

test('keeps the saved basis visible when changing a frequent meal portion', async t => {
  await I18N.changeLanguage('en-GB')
  const input = {
    kind: 'meal',
    name: 'Oats',
    isPer100: true,
    weight: 320,
    calories: 150,
    protein: 5,
    carbs: 20,
    fat: 2.5,
  }
  t.mock.method(globalThis, 'fetch', async (path: string) =>
    Response.json(
      path === '/api/library'
        ? [{ id: 1, input, uses: 2, last: { unit: 'g', amount: 160 }, revision: 1 }]
        : [],
    ),
  )
  render(<Dashboard username="Test" initialGoals={GOALS} onSignOut={() => {}} />)
  await screen.findByText(en.log.empty)
  click(en.log.add)
  const meal = await screen.findByRole('button', { name: /Oats.*320 g.*480 kcal/ })
  meal.click()
  const grams = await screen.findByLabelText(en.library.grams)
  assert.equal((grams as HTMLInputElement).value, '320')
  enter(grams, '160')
  screen.getByText('Saved values for 100 g')
  screen.getByText('150 kcal')
  screen.getByText('240 kcal')
})
