import assert from 'node:assert/strict'
import test from 'node:test'

import { initI18n } from '@/i18n'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen, waitFor } from '@/testDom'

import { Dashboard } from './Dashboard'

initI18n()

test('keeps the previous date and meals together until the requested day loads', async t => {
  let finish!: (response: Response) => void
  const pending = new Promise<Response>(resolve => {
    finish = resolve
  })
  t.mock
    .method(globalThis, 'fetch', () => pending)
    .mock.mockImplementationOnce(async () => Response.json([]))
  render(
    <Dashboard
      username="Test"
      initialGoals={{ calories: null, protein: null, carbs: null, fat: null }}
      onSignOut={() => {}}
    />,
  )
  const empty = await screen.findByText(sv.log.empty)
  const date = screen.getByRole('button', { name: sv.day.today })
  const today = date.textContent
  click(sv.day.previous)
  assert.equal(date.textContent, today)
  assert.ok(empty.closest('main[inert]'))
  assert.equal(screen.queryByText(sv.log.loading), null)

  finish(
    Response.json([
      { id: 1, name: 'Soup', time: '12:00', calories: 80, protein: 4, carbs: 7, fat: 4 },
    ]),
  )
  await waitFor(() => assert.notEqual(date.textContent, today))
  assert.ok(screen.getByText('Soup').closest('main:not([inert])'))
})

test('searches and logs a recipe on the selected day with an explicit portion and time', async t => {
  const ingredient = {
    name: 'Beans',
    weight: 800,
    isPer100: true,
    calories: 240,
    protein: 10,
    carbs: 30,
    fat: 4,
  }
  const input = {
    kind: 'recipe',
    name: 'Chili',
    weight: 1200,
    servings: 4,
    ingredients: [ingredient],
  }
  let date = ''
  const logs: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, request: RequestInit) => {
    if (path.startsWith('/api/meals?date=')) {
      date = path.split('=')[1]
      return Response.json([])
    }
    if (path === '/api/library') {
      return Response.json([{ id: 1, input, uses: 0, revision: 1, last: null }])
    }
    if (path === '/api/library/1/log') {
      logs.push(JSON.parse(String(request.body)))
      return Response.json({
        id: 1,
        date,
        name: 'Chili',
        source: 'manual',
        time: '13:10',
        calories: 720,
        protein: 30,
        carbs: 90,
        fat: 12,
      })
    }
    throw Error(path)
  })
  render(
    <Dashboard
      username="Test"
      initialGoals={{ calories: null, protein: null, carbs: null, fat: null }}
      onSignOut={() => {}}
    />,
  )
  await screen.findByText(sv.log.empty)
  const today = date
  click(sv.day.previous)
  await waitFor(() => assert.notEqual(date, today))
  click(sv.log.add)
  click(sv.library.title)
  await screen.findByText('Chili')
  const search = screen.getByRole('searchbox')
  enter(search, 'soup')
  screen.getByText(sv.library.none)
  enter(search, 'CHIL')
  screen.getByText('Chili').closest('button')!.click()
  const grams = await screen.findByLabelText(sv.library.grams)
  assert.equal((grams as HTMLInputElement).value, '')
  enter(grams, '350')
  screen.getByText('560 kcal')
  click(sv.library.servings)
  enter(screen.getByLabelText(sv.library.count), '1,5')
  screen.getByText('720 kcal')
  enter(screen.getByLabelText(sv.log.time), '13:10')
  assert.equal(logs.length, 0)
  click(sv.library.log)
  await waitFor(() => assert.ok(!screen.queryByRole('dialog')))
  assert.deepEqual(logs, [{ date, time: '13:10', unit: 'servings', amount: 1.5, revision: 1 }])
  screen.getByText('Chili')
})
