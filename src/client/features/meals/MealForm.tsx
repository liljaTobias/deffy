import { ChevronRight, PenLine, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'
import { NutritionFields } from '@/features/nutrition/NutritionFields'
import { readNutrition } from '@/features/nutrition/readNutrition'

import { Library } from './Library'
import { Review } from './Review'
import { useEstimate } from './useEstimate'

import type { Meal } from '../../../shared/model'
import type { FormEvent } from 'react'

export type MealFormMode = { mode: 'add'; meal?: never } | { mode: 'edit' | 'repeat'; meal: Meal }

type MealFormProps = MealFormMode & {
  date: string
  draft: string
  onDraftChange: (value: string) => void
  onSave: (meal: Meal) => void
  isDeleting: boolean
  onClose: () => void
}

export const MealForm = ({
  mode,
  meal: initialMeal,
  date,
  draft,
  onDraftChange,
  onSave,
  isDeleting,
  onClose,
}: MealFormProps) => {
  const { t } = useTranslation()
  const [time] = useState(() =>
    mode === 'edit' ? initialMeal.time : new Date().toTimeString().slice(0, 5),
  )
  const { foods, setFoods, title, setTitle, isEstimating, estimateError, estimate } =
    useEstimate(initialMeal)
  const [isPending, setPending] = useState(false)
  const [hasFailed, setFailed] = useState(false)
  const isBusy = isDeleting || isPending || isEstimating
  const [method, setMethod] = useState<'ai' | 'manual'>()
  const manualForm = useRef<HTMLFormElement>(null)
  const [manualDraft, setManualDraft] = useState<FormData>()
  const isNew = mode === 'add' && !foods
  const handleBack = () => {
    if (manualForm.current) {
      setManualDraft(new FormData(manualForm.current))
    }
    setFailed(false)
    setMethod(undefined)
  }

  if (isNew && !method) {
    return (
      <Library date={date} isDeleting={isDeleting} onSave={onSave} onClose={onClose}>
        <div className="grid [&_button]:flex [&_button]:min-h-15 [&_button]:gap-3 [&_button]:rounded-none [&_button]:border-t [&_button]:border-line [&_button]:font-semibold">
          <button onClick={() => setMethod('ai')}>
            <Sparkles className="text-clay" />
            {t('ai.estimate')}
            <ChevronRight className="ml-auto" size={18} />
          </button>
          <button onClick={() => setMethod('manual')}>
            <PenLine className="text-clay" />
            {t('log.manual')}
            <ChevronRight className="ml-auto" size={18} />
          </button>
        </div>
      </Library>
    )
  }

  if (isNew && method === 'ai') {
    const estimateLabel = estimateError ? 'log.retry' : 'ai.estimate'
    return (
      <Sheet title={t('ai.describe')} isBusy={isBusy} onBack={handleBack} onClose={onClose}>
        <form
          className="grid gap-4"
          onSubmit={event => {
            event.preventDefault()
            if (isBusy || !draft.trim()) return
            void estimate(draft)
          }}
        >
          <label>
            {t('log.entry')}
            <textarea
              autoFocus
              required
              rows={4}
              maxLength={500}
              disabled={isBusy}
              className="mt-1.5 block w-full resize-y rounded-lg border border-[#ccc6b6] bg-white p-2.5 text-base"
              value={draft}
              onChange={event => onDraftChange(event.target.value)}
            />
          </label>
          {estimateError && <p role="alert">{t('ai.' + estimateError)}</p>}
          <button className="save" disabled={isBusy || !draft.trim()}>
            {t(isEstimating ? 'ai.loading' : estimateLabel)}
          </button>
          {estimateError && (
            <button
              className="secondary"
              type="button"
              disabled={isBusy}
              onClick={() => setMethod('manual')}
            >
              {t('log.manual')}
            </button>
          )}
        </form>
      </Sheet>
    )
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return
    const form = new FormData(event.currentTarget)
    const data = {
      ...(foods ? { items: foods } : readNutrition(form)),
      name: form.get('name'),
      date,
      time: form.get('time'),
    }
    setPending(true)
    setFailed(false)
    try {
      const addedSource = foods ? 'ai' : 'manual'
      const meal =
        mode === 'edit'
          ? await api<Meal>('/meals/' + initialMeal.id, 'PATCH', data)
          : await api<Meal>('/meals', 'POST', {
              ...data,
              source: mode === 'repeat' ? 'repeat' : addedSource,
            })
      onSave(meal)
      if (mode === 'add') {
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
    <Sheet
      title={t(isNew ? 'log.manual' : 'log.' + mode)}
      isBusy={isBusy}
      onClose={onClose}
      onBack={isNew ? handleBack : undefined}
    >
      <form ref={manualForm} onSubmit={handleSave} className="grid gap-4">
        <label>
          {t('log.name')}
          <input
            autoFocus={isNew}
            required
            name="name"
            maxLength={500}
            pattern=".*\S.*"
            value={isNew ? draft.replace(/[\r\n]+/g, ' ') : title}
            disabled={isBusy}
            onChange={event => (isNew ? onDraftChange : setTitle)(event.target.value)}
          />
        </label>
        <label>
          {t('log.time')}
          <input
            type="time"
            required
            name="time"
            defaultValue={manualDraft?.get('time')?.toString() ?? time}
          />
        </label>
        <fieldset hidden={!!foods} disabled={!!foods} className="grid gap-4">
          <NutritionFields values={initialMeal} draft={manualDraft} />
        </fieldset>
        {foods && <Review foods={foods} onChange={setFoods} />}
        {mode === 'add' && foods && (
          <button
            type="button"
            className="secondary"
            disabled={isBusy}
            onClick={() => {
              setFailed(false)
              setFoods(undefined)
            }}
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
