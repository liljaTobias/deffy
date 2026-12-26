import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NutritionFields } from '@/features/nutrition/NutritionFields'

import { AMOUNT, LIBRARY_INPUT, portion } from '../../../shared/library'
import { NutritionSummary } from './NutritionSummary'

import type { LibraryInput } from '../../../shared/library'
import type { FormEvent } from 'react'

type LibraryEditorProps = {
  initial?: LibraryInput
  isEditing: boolean
  isBusy: boolean
  onSave: (input: LibraryInput) => Promise<void>
  onRemove: () => Promise<void>
}

const decimal = (raw: string) => (raw ? Number(raw.replace(',', '.')) : undefined)

const readEditor = (form: HTMLFormElement, isRecipe: boolean, removed?: number) => {
  const data = new FormData(form)
  const name = data.get('name')
  const numberAt = (key: string, index = 0) => decimal(String(data.getAll(key)[index] ?? ''))
  const nutrients = (index: number) => ({
    weight: numberAt('grams', index),
    isPer100: data.getAll('basis')[index] === '100',
    calories: numberAt('calories', index),
    protein: numberAt('protein', index),
    carbs: numberAt('carbs', index),
    fat: numberAt('fat', index),
  })
  const input = isRecipe
    ? {
        kind: 'recipe',
        name,
        ingredients: data
          .getAll('ingredient')
          .map((name, i) => ({ name, ...nutrients(i) }))
          .filter((_, i) => i !== removed),
        weight: numberAt('finished'),
        servings: numberAt('servings'),
      }
    : { kind: 'meal', name, ...nutrients(0) }
  return LIBRARY_INPUT.safeParse(input).data
}

export const LibraryEditor = ({
  initial,
  isEditing,
  isBusy,
  onSave,
  onRemove,
}: LibraryEditorProps) => {
  const { t, i18n } = useTranslation()
  const isRecipe = initial?.kind === 'recipe'
  const hasUnknownWeight = initial?.kind === 'meal' && !initial.weight
  const weightLabel = hasUnknownWeight ? 'editor.original' : 'editor.weight'
  const [rows, setRows] = useState(() =>
    isRecipe && initial.ingredients.length ? initial.ingredients.map((_, i) => i) : [0],
  )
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
    const input = readEditor(event.currentTarget, isRecipe)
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
      onChange={event => setPreview(readEditor(event.currentTarget, isRecipe))}
    >
      <fieldset className="grid min-w-0 gap-4" disabled={isBusy}>
        <label>
          {t(isRecipe ? 'editor.recipe' : 'log.name')}
          <input
            autoFocus
            required
            name="name"
            maxLength={500}
            pattern=".*\S.*"
            defaultValue={initial?.name}
          />
        </label>
        {rows.map((id, i) => {
          const item = isRecipe ? initial.ingredients[id] : initial
          return (
            <fieldset key={id} className="grid min-w-0 gap-3">
              {isRecipe && (
                <div className="flex items-end gap-2 border-t border-line pt-3">
                  <label className="grow">
                    {t('editor.ingredient', { number: i + 1 })}
                    <input
                      required
                      name="ingredient"
                      autoFocus={!item && id > 0}
                      maxLength={120}
                      pattern=".*\S.*"
                      defaultValue={item?.name}
                    />
                  </label>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="text-danger"
                      aria-label={t('ai.remove', {
                        name: t('editor.ingredient', { number: i + 1 }),
                      })}
                      onClick={event => {
                        setRows(rows.filter(row => row !== id))
                        setPreview(readEditor(event.currentTarget.form!, true, i))
                      }}
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              )}
              <label>
                {t(isRecipe ? 'editor.used' : weightLabel)}
                <input name="grams" required={!hasUnknownWeight} {...amountProps(item?.weight)} />
              </label>
              {hasUnknownWeight && <p className="mt-0">{t('editor.hint')}</p>}
              {!hasUnknownWeight && (
                <label>
                  {t('editor.basis')}
                  <select name="basis" defaultValue={item?.isPer100 ? '100' : 'amount'}>
                    <option value="amount">{t('editor.amount')}</option>
                    <option value="100">{t('editor.hundred')}</option>
                  </select>
                </label>
              )}
              <NutritionFields values={item} />
            </fieldset>
          )
        })}
        {isRecipe && (
          <>
            {rows.length < 30 && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setRows([...rows, Math.max(...rows, initial.ingredients.length - 1) + 1])
                  setPreview(undefined)
                }}
              >
                {t('editor.add')}
              </button>
            )}
            <label>
              {t('editor.finished')}
              <input name="finished" {...amountProps(initial.weight)} />
            </label>
            <p className="-mt-2">{t('editor.yieldHint')}</p>
            <label>
              {t('editor.servings')}
              <input name="servings" {...amountProps(initial.servings)} />
            </label>
          </>
        )}
        {preview && (
          <div className="grid gap-2 border-t border-line pt-3" aria-live="polite">
            <b>{t(isRecipe ? 'editor.batch' : 'editor.usual')}</b>
            <NutritionSummary values={portion(preview, 'whole', 1)} />
            {preview.weight && (
              <>
                <b>{t('editor.hundred')}</b>
                <NutritionSummary values={portion(preview, 'g', 100)} />
              </>
            )}
            {preview.kind === 'recipe' && preview.servings && (
              <>
                <b>{t('editor.serving')}</b>
                <NutritionSummary values={portion(preview, 'servings', 1)} />
              </>
            )}
            {preview.kind === 'recipe' && !preview.weight && !preview.servings && (
              <p className="mt-0">{t('editor.missing')}</p>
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
