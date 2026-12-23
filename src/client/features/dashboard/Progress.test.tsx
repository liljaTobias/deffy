import assert from 'node:assert/strict'
import test from 'node:test'

import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { render, screen, within } from '@/testDom'

import { Progress } from './Progress'

import type { Goals, Meal } from '../../../shared/model'

const I18N = initI18n()
const MEAL: Meal = {
  id: 1,
  date: '2026-01-01',
  time: '12:00',
  name: 'Lunch',
  source: 'manual',
  calories: 400,
  protein: 20,
  carbs: 50,
  fat: 12,
}
const NO_GOALS = { calories: null, protein: null, carbs: null, fat: null }

const checkProgress = (goals: Goals, amount: string, label: string, filledTicks: number) => {
  const { container } = render(<Progress meals={[MEAL]} goals={goals} onConfigure={() => {}} />)
  const heading = within(screen.getByRole('heading', { level: 1 }))
  heading.getByText(amount)
  heading.getByText(label)
  assert.equal(container.querySelectorAll('svg line').length, 61)
  assert.equal(container.querySelectorAll('line[stroke="var(--color-clay)"]').length, filledTicks)
}

const checkMacro = (label: string, amount: string, width?: string) => {
  const row = screen.getByText(label).parentElement
  assert.ok(row)
  assert.equal(row.querySelector('span')?.textContent, amount)
  const track = row.nextElementSibling
  if (width === undefined) return assert.equal(track, null)
  assert.ok(track)
  assert.equal(track.querySelector('div')?.style.width, width)
}

for (const [locale, { day }] of Object.entries({ 'sv-SE': sv, 'en-GB': en })) {
  test(locale + ' shows intake without targets or bars when no goals are set', async () => {
    await I18N.changeLanguage(locale)
    checkProgress(NO_GOALS, '400', day.intake, 0)
    screen.getByRole('button', { name: day.set })
    checkMacro(day.protein, '20 g')
    checkMacro(day.carbs, '50 g')
    checkMacro(day.fat, '12 g')
  })

  test(locale + ' shows calories remaining and only the configured macro target', async () => {
    await I18N.changeLanguage(locale)
    checkProgress({ ...NO_GOALS, calories: 640, protein: 40 }, '240', day.remaining, 38)
    checkMacro(day.protein, '20 / 40 g', '50%')
    checkMacro(day.carbs, '50 g')
    checkMacro(day.fat, '12 g')
  })

  test(locale + ' shows zero remaining and full indicators at each target', async () => {
    await I18N.changeLanguage(locale)
    checkProgress({ calories: 400, protein: 20, carbs: 50, fat: 12 }, '0', day.remaining, 61)
    checkMacro(day.protein, '20 / 20 g', '100%')
    checkMacro(day.carbs, '50 / 50 g', '100%')
    checkMacro(day.fat, '12 / 12 g', '100%')
  })

  test(locale + ' shows the excess without extending the scale or bars past full', async () => {
    await I18N.changeLanguage(locale)
    checkProgress({ calories: 300, protein: 10, carbs: 25, fat: 6 }, '100', day.over, 61)
    checkMacro(day.protein, '20 / 10 g', '100%')
    checkMacro(day.carbs, '50 / 25 g', '100%')
    checkMacro(day.fat, '12 / 6 g', '100%')
  })
}
