import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'

import { AMOUNT, canMeasure, portion } from '../../../shared/library'
import { NUTRITION } from '../../../shared/model'
import { NutritionSummary } from './NutritionSummary'

import type { LibraryItem } from '../../../shared/library'
import type { Meal } from '../../../shared/model'
import type { FormEvent } from 'react'

export const defaultPortion = ({ input, last }: LibraryItem) => {
  if (input.kind === 'recipe' && last && canMeasure(input, last.unit)) return last
  if (input.weight) {
    return { unit: 'g' as const, amount: input.kind === 'recipe' ? 100 : input.weight }
  }
  if (input.kind === 'recipe' && input.servings) return { unit: 'servings' as const, amount: 1 }
  return { unit: 'whole' as const, amount: 1 }
}

type LogPortionProps = {
  item: LibraryItem
  date: string
  isDeleting: boolean
  onSave: (meal: Meal) => void
  onBack: () => void
  onEdit: () => void
  onClose: () => void
}

export const LogPortion = ({
  item,
  date,
  isDeleting,
  onSave,
  onBack,
  onEdit,
  onClose,
}: LogPortionProps) => {
  const { t, i18n } = useTranslation()
  const { input, last } = item
  const initial = defaultPortion(item)
  const [unit, setUnit] = useState(initial.unit)
  const [value, setValue] = useState(() =>
    input.kind === 'recipe' && initial.unit === 'g' && last?.unit !== 'g'
      ? ''
      : initial.amount.toLocaleString(i18n.language, { useGrouping: false }),
  )
  const [time, setTime] = useState(() => new Date().toTimeString().slice(0, 5))
  const [error, setError] = useState('')
  const [isPending, setPending] = useState(false)
  const isBusy = isPending || isDeleting
  const amount = Number(value.replace(',', '.'))
  const canLog = canMeasure(input, unit)
  const isValid = /^\d+([.,]\d{1,2})?$/.test(value) && AMOUNT.safeParse(amount).success
  const preview =
    isValid && canLog ? NUTRITION.safeParse(portion(input, unit, amount)).data : undefined
  const handleLog = async (event: FormEvent) => {
    event.preventDefault()
    if (!preview || isBusy) return
    setPending(true)
    try {
      const meal = await api<Meal>('/library/' + item.id + '/log', 'POST', {
        amount,
        unit,
        time,
        date,
        revision: item.revision,
      })
      onSave(meal)
      onClose()
    } catch (err) {
      setError(
        err instanceof Error && ['changed', 'notFound'].includes(err.message)
          ? 'library.changed'
          : 'error.failed',
      )
      setPending(false)
    }
  }
  return (
    <Sheet title={t('library.log')} onBack={onBack} onClose={onClose} isBusy={isBusy}>
      <div className="flex items-center justify-between gap-2">
        <b className="wrap-anywhere">{input.name}</b>
        <button className="secondary" disabled={isBusy} onClick={onEdit}>
          {t('log.edit')}
        </button>
      </div>
      {!canLog ? (
        <p>{t('editor.missing')}</p>
      ) : (
        <form className="grid gap-4" onSubmit={handleLog}>
          {input.kind === 'recipe' && input.weight && input.servings && (
            <div className="grid grid-cols-2 gap-2">
              {(['g', 'servings'] as const).map(method => (
                <button
                  key={method}
                  type="button"
                  aria-pressed={unit === method}
                  className="secondary aria-pressed:border-clay aria-pressed:text-clay"
                  onClick={() => {
                    if (unit === method) return
                    setUnit(method)
                    setValue('')
                  }}
                >
                  {t('library.' + method)}
                </button>
              ))}
            </div>
          )}
          {input.kind === 'meal' && input.weight && (
            <div className="border-b border-line pb-3 text-sm text-muted">
              {t('library.basis', {
                grams: (input.isPer100 ? 100 : input.weight).toLocaleString(i18n.language),
              })}
              <NutritionSummary values={input} />
            </div>
          )}
          {unit === 'whole' ? (
            <span>
              {t('library.whole')} · {t('library.unknown')}
            </span>
          ) : (
            <label>
              {t(unit === 'g' ? 'library.grams' : 'library.count')}
              <input
                autoFocus={!value}
                inputMode="decimal"
                required
                value={value}
                onChange={event => setValue(event.target.value)}
                aria-invalid={!!value && !preview}
              />
            </label>
          )}
          <div aria-live="polite">
            {preview ? (
              <NutritionSummary values={preview} />
            ) : (
              value && <span role="alert">{t('editor.invalid')}</span>
            )}
          </div>
          <div className="flex items-end justify-between gap-3">
            <time dateTime={date}>
              {new Date(date + 'T00:00').toLocaleDateString(i18n.language, { dateStyle: 'long' })}
            </time>
            <label>
              {t('log.time')}
              <input
                type="time"
                required
                value={time}
                onChange={event => setTime(event.target.value)}
              />
            </label>
          </div>
          {error && <span role="alert">{t(error)}</span>}
          <button className="save" disabled={isBusy || !preview}>
            {t('library.log')}
          </button>
        </form>
      )}
    </Sheet>
  )
}
