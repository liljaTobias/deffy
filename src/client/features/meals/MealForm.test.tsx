import i18n from 'i18next'
import { JSDOM } from 'jsdom'
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { initReactI18next } from 'react-i18next'

import { Dashboard } from '@/features/dashboard/Dashboard'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'

import { MEAL_INPUT } from '../../../shared/model'

import type { TestContext } from 'node:test'

const { window } = new JSDOM()
Object.assign(globalThis, { window, document: window.document, FormData: window.FormData })
// jsdom lacks modal methods. React unmounts the dialog on close.
window.HTMLDialogElement.prototype.showModal = () =>
  document.querySelector('dialog')?.setAttribute('open', '')
window.HTMLDialogElement.prototype.close = () => {}

// React DOM detects input event support at import time.
const { cleanup, fireEvent, render, screen, within } = await import('@testing-library/react/pure')
afterEach(cleanup)

await i18n.use(initReactI18next).init({
  resources: { 'en-GB': { translation: en }, 'sv-SE': { translation: sv } },
  lng: 'en-GB',
})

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

const enter = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const startEstimate = async (t: TestContext, shouldFail = false) => {
  const estimates: unknown[] = []
  const saves: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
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
  enter(await screen.findByLabelText(i18n.t('log.entry')), DRAFT)
  click(i18n.t('log.add'))
  const form = within(screen.getByRole('dialog'))
  click(i18n.t('ai.estimate'))
  if (shouldFail) {
    assert.equal((await form.findByRole('alert')).textContent, i18n.t('ai.timeout'))
    assert.equal(form.getByDisplayValue(DRAFT), form.getByLabelText(i18n.t('log.entry')))
  } else {
    await form.findByText(i18n.t('ai.uncertain'))
  }
  assert.deepEqual(estimates, [{ description: DRAFT }])
  assert.equal(saves.length, 0)
  return { estimates, saves, form }
}

for (const [locale, { log, ai, day }] of Object.entries({ 'en-GB': en, 'sv-SE': sv })) {
  test(
    locale + ' saves the reviewed foods once and updates daily intake after confirmation',
    async t => {
      await i18n.changeLanguage(locale)
      const { saves, form } = await startEstimate(t)
      enter(form.getByLabelText(ai.portion + ' (ml)'), '200')
      assert.equal(form.queryByText(ai.uncertain), null)
      enter(form.getAllByRole('textbox', { name: day.protein + ' (g)' })[0], '12')
      click(i18n.t('ai.remove', { name: 'Bread' }))
      form.getByText('160 kcal')
      assert.equal(saves.length, 0)
      click(log.save)
      await screen.findByText('Lunch')
      assert.equal(saves.length, 1)
      const saved = MEAL_INPUT.parse(saves[0])
      assert.equal(saved.source, 'ai')
      assert.deepEqual(saved.items, [
        { ...SOUP, amount: 200, uncertain: false, calories: 160, protein: 12, carbs: 14, fat: 8 },
      ])
      within(screen.getByRole('heading', { level: 1 })).getByText('220')
      for (const [label, grams] of [
        [day.protein, 15],
        [day.carbs, 19],
        [day.fat, 11],
      ] as const) {
        const row = screen.getByText(label).parentElement
        assert.ok(row)
        within(row).getByText(String(grams))
      }
    },
  )

  test(locale + ' retries with the original draft and returns to review', async t => {
    await i18n.changeLanguage(locale)
    const { estimates, saves, form } = await startEstimate(t, true)
    click(log.retry)
    await form.findByText(ai.uncertain)
    assert.deepEqual(estimates, [{ description: DRAFT }, { description: DRAFT }])
    assert.equal(form.queryByRole('alert'), null)
    assert.equal(saves.length, 0)
  })

  test(locale + ' saves the draft manually after an estimate fails', async t => {
    await i18n.changeLanguage(locale)
    const { estimates, saves, form } = await startEstimate(t, true)
    enter(form.getByLabelText(log.calories), '220')
    enter(form.getByLabelText(day.protein + ' (g)'), '10')
    enter(form.getByLabelText(day.carbs + ' (g)'), '27')
    enter(form.getByLabelText(day.fat + ' (g)'), '8')
    click(log.save)
    await screen.findByText(DRAFT)
    assert.equal(estimates.length, 1)
    assert.equal(saves.length, 1)
    assert.partialDeepStrictEqual(saves[0], {
      name: DRAFT,
      source: 'manual',
      calories: 220,
      protein: 10,
      carbs: 27,
      fat: 8,
    })
  })
}
