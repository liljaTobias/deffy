import assert from 'node:assert/strict'
import test from 'node:test'

import { initI18n } from '@/i18n'
import sv from '@/locales/sv-SE.json'
import { click, render, screen, waitFor } from '@/testDom'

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
