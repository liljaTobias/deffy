import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'
import { NutritionFields } from '@/features/nutrition/NutritionFields'
import { readNutrition } from '@/features/nutrition/readNutrition'

import { Review } from './Review'
import { useEstimate } from './useEstimate'

import type { Meal } from '../../../shared/model'
import type { FormEvent } from 'react'

type MealFormProps = {
  editing?: Meal
  date: string
  draft: string
  onDraftChange: (value: string) => void
  onSave: (meal: Meal) => void
  isDeleting: boolean
  onClose: () => void
}

export const MealForm = ({
  editing,
  date,
  draft,
  onDraftChange,
  onSave,
  isDeleting,
  onClose,
}: MealFormProps) => {
  const { t } = useTranslation()
  const [time] = useState(() => editing?.time ?? new Date().toTimeString().slice(0, 5))
  const { foods, setFoods, title, setTitle, isEstimating, estimateError, estimate } =
    useEstimate(editing)
  const [isPending, setPending] = useState(false)
  const [hasFailed, setFailed] = useState(false)
  const isBusy = isDeleting || isPending || isEstimating
  const isDescribing = !editing && !foods

  const estimateLabel = estimateError ? 'log.retry' : 'ai.estimate'
  const handleEstimate = () => {
    if (isBusy) return
    setFailed(false)
    void estimate(draft)
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return
    const form = new FormData(event.currentTarget)
    const data = {
      ...(foods ? { items: foods } : readNutrition(form)),
      name: isDescribing ? draft : title,
      date,
      time: form.get('time'),
    }
    setPending(true)
    setFailed(false)
    try {
      const meal = editing
        ? await api<Meal>('/meals/' + editing.id, 'PATCH', data)
        : await api<Meal>('/meals', 'POST', { ...data, source: foods ? 'ai' : 'manual' })
      onSave(meal)
      if (!editing) {
        onDraftChange('')
      }
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <Sheet title={t(editing ? 'log.edit' : 'log.add')} isBusy={isBusy} onClose={onClose}>
      <form onSubmit={handleSave} className="grid gap-4">
        <input
          required
          name="name"
          maxLength={500}
          pattern=".*\S.*"
          aria-label={t('log.entry')}
          value={isDescribing ? draft : title}
          disabled={isBusy}
          onChange={event => (isDescribing ? onDraftChange : setTitle)(event.target.value)}
        />
        {isDescribing && (
          <>
            <button
              type="button"
              className="secondary border-current font-semibold text-clay"
              onClick={handleEstimate}
              disabled={isBusy || !draft.trim()}
            >
              {t(isEstimating ? 'ai.loading' : estimateLabel)}
            </button>
            {estimateError && (
              <p className="-mt-1.5" role="alert">
                {t('ai.' + estimateError)}
              </p>
            )}
            <p className="-mt-1.5">{t('ai.manual')}</p>
          </>
        )}
        <label>
          {t('log.time')}
          <input type="time" required name="time" defaultValue={time} />
        </label>
        <fieldset hidden={!!foods} disabled={!!foods || isEstimating} className="grid gap-4">
          <NutritionFields values={editing} />
        </fieldset>
        {foods && <Review foods={foods} onChange={setFoods} />}
        {!editing && foods && (
          <button
            type="button"
            className="secondary"
            disabled={isBusy}
            onClick={() => setFoods(undefined)}
          >
            {t('ai.back')}
          </button>
        )}
        <button disabled={isBusy} className="save">
          {t('log.save')}
        </button>
      </form>
      {hasFailed && <p role="alert">{t('error.failed')}</p>}
    </Sheet>
  )
}
