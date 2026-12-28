import assert from 'node:assert/strict'
import { test } from 'node:test'

import { initI18n } from '@/i18n'
import en from '@/locales/en-GB.json'
import sv from '@/locales/sv-SE.json'
import { click, enter, render, screen } from '@/testDom'

import { LibraryEditor } from './LibraryEditor'

import type { LibraryInput } from '../../../shared/library'

const I18N = initI18n()

for (const [locale, { editor, log, day, error }] of Object.entries({ 'en-GB': en, 'sv-SE': sv })) {
  test(locale + ' previews a meal and keeps all values when saving fails', async () => {
    await I18N.changeLanguage(locale)
    const saves: LibraryInput[] = []
    render(
      <LibraryEditor
        isBusy={false}
        isEditing={false}
        onRemove={async () => {}}
        onSave={async input => {
          saves.push(input)
          if (saves.length === 1) throw new Error()
        }}
      />,
    )
    enter(screen.getByLabelText(log.name), 'Oats')
    enter(screen.getByRole('combobox'), '100')
    enter(screen.getByLabelText(log.calories), '150')
    enter(screen.getByLabelText(day.protein + ' (g)'), '3,5')
    enter(screen.getByLabelText(day.carbs + ' (g)'), '15.5')
    enter(screen.getByLabelText(day.fat + ' (g)'), '8')
    enter(screen.getByLabelText(editor.weight), '0')
    click(editor.save)
    assert.equal(saves.length, 0)
    enter(screen.getByLabelText(editor.weight), '320')
    screen.getByText('480 kcal')
    screen.getByText('150 kcal')
    click(editor.save)
    assert.equal((await screen.findByRole('alert')).textContent, error.failed)
    click(editor.save)
    assert.equal(saves.length, 2)
    assert.deepEqual(saves[0], saves[1])
    assert.deepEqual(saves[1], {
      kind: 'meal',
      name: 'Oats',
      weight: 320,
      isPer100: true,
      calories: 150,
      protein: 3.5,
      carbs: 15.5,
      fat: 8,
    })
  })
}
