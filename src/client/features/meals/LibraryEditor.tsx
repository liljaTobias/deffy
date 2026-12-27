import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NutritionFields } from '@/features/nutrition/NutritionFields'

import { AMOUNT, LIBRARY_INPUT, portion } from '../../../shared/library'
import { NutritionSummary } from './NutritionSummary'

import type { LibraryInput } from '../../../shared/library'
import type { FormEvent } from 'react'

type LibraryEditorProps = {
  initial?: Extract<LibraryInput, { kind: 'meal' }>
  isEditing: boolean
  isBusy: boolean
  onSave: (input: LibraryInput) => Promise<void>
  onRemove: () => Promise<void>
}

const decimal = (raw: string) => (raw ? Number(raw.replace(',', '.')) : undefined)

const readEditor = (form: HTMLFormElement) => {
  const data = new FormData(form)
  const numberAt = (key: string) => decimal(String(data.get(key) ?? ''))
  return LIBRARY_INPUT.safeParse({
    kind: 'meal',
    name: data.get('name'),
    weight: numberAt('grams'),
    isPer100: data.get('basis') === '100',
    calories: numberAt('calories'),
    protein: numberAt('protein'),
    carbs: numberAt('carbs'),
    fat: numberAt('fat'),
  }).data
}

export const LibraryEditor = ({
  initial,
  isEditing,
  isBusy,
  onSave,
  onRemove,
}: LibraryEditorProps) => {
  const { t, i18n } = useTranslation()
  const hasUnknownWeight = !!initial && !initial.weight
  const weightLabel = hasUnknownWeight ? 'editor.original' : 'editor.weight'
  const [preview, setPreview] = useState(() => LIBRARY_INPUT.safeParse(initial).data)
  const [error, setError] = useState<string>()
  const amountProps = (value?: number) => ({
    defaultValue: value?.toLocaleString(i18n.language, { useGrouping: false }),
    inputMode: 'decimal' as const,
    pattern: '[0-9]{1,5}([.,][0-9]{1,2})?',
    onChange: ({ currentTarget: field }: FormEvent<HTMLInputElement>) => {
      field.setCustomValidity(
        !field.value || AMOUNT.safeParse(decimal(field.value)).success ? '' : t('ai.amount'),
      )
    },
  })
  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return
    const input = readEditor(event.currentTarget)
    if (!input) return setError('editor.invalid')
    setError(undefined)
    try {
      await onSave(input)
    } catch {
      setError('error.failed')
    }
  }
  const handleRemove = async () => {
    if (!window.confirm(t('editor.confirm', { name: initial?.name }))) return
    try {
      await onRemove()
    } catch {
      setError('error.failed')
    }
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={handleSave}
      onChange={event => setPreview(readEditor(event.currentTarget))}
    >
      <fieldset className="grid min-w-0 gap-4" disabled={isBusy}>
        <label>
          {t('log.name')}
          <input
            autoFocus
            required
            name="name"
            maxLength={500}
            pattern=".*\S.*"
            defaultValue={initial?.name}
          />
        </label>
        <label>
          {t(weightLabel)}
          <input name="grams" required={!hasUnknownWeight} {...amountProps(initial?.weight)} />
        </label>
        {hasUnknownWeight && <p className="mt-0">{t('editor.hint')}</p>}
        {!hasUnknownWeight && (
          <label>
            {t('editor.basis')}
            <select name="basis" defaultValue={initial?.isPer100 ? '100' : 'amount'}>
              <option value="amount">{t('editor.amount')}</option>
              <option value="100">{t('editor.hundred')}</option>
            </select>
          </label>
        )}
        <NutritionFields values={initial} />
        {preview && (
          <div className="grid gap-2 border-t border-line pt-3" aria-live="polite">
            <b>{t('editor.usual')}</b>
            <NutritionSummary values={portion(preview, 'whole', 1)} />
            {preview.weight && (
              <>
                <b>{t('editor.hundred')}</b>
                <NutritionSummary values={portion(preview, 'g', 100)} />
              </>
            )}
          </div>
        )}
        {error && <p role="alert">{t(error)}</p>}
        <button className="save">{t('editor.save')}</button>
        {isEditing && (
          <button className="text-danger" type="button" onClick={handleRemove}>
            {t('log.delete')}
          </button>
        )}
      </fieldset>
    </form>
  )
}
