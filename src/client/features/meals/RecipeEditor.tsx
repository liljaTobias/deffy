import clsx from 'clsx'
import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'

import {
  AMOUNT,
  DRAFT_INGREDIENT,
  RECIPE,
  normalizeIngredient,
  parseQuantity,
  portion,
  scaleRecipe,
} from '../../../shared/library'
import { NUTRITION } from '../../../shared/model'
import { NutritionSummary } from './NutritionSummary'
import { RecipeIngredient } from './RecipeIngredient'

import type { DraftIngredient, Recipe, RecipeDraft } from '../../../shared/library'
import type { Meal } from '../../../shared/model'
import type { FormEvent } from 'react'

type RecipeEditorProps = {
  initial: Recipe
  id?: number
  date: string
  isBusy: boolean
  onBack: () => void
  onClose: () => void
  onSave: (input: Recipe) => Promise<void>
  onLog: (meal: Meal) => void
  onRemove: () => Promise<void>
}

const errorKey = (code?: string) => {
  if (!code) return undefined
  if (['unavailable', 'timeout', 'limited'].includes(code)) return 'ai.' + code
  if (['importFailed', 'tooLong', 'tooMany', 'estimateFailed'].includes(code)) {
    return 'recipe.' + code
  }
  if (code === 'changed' || code === 'notFound') return 'library.changed'
  if (code === 'invalid') return 'editor.invalid'
  return 'error.failed'
}

const makeRows = (foods: DraftIngredient[]) => foods.map((food, id) => ({ id, food }))

export const RecipeEditor = ({
  initial,
  id,
  date,
  isBusy,
  onBack,
  onClose,
  onSave,
  onLog,
  onRemove,
}: RecipeEditorProps) => {
  const { t, i18n } = useTranslation()
  const format = (n?: number) => n?.toLocaleString(i18n.language, { useGrouping: false }) ?? ''
  const [isStarting, setStarting] = useState(!id && !initial.ingredients.length)
  const [text, setText] = useState('')
  const [needsReview, setNeedsReview] = useState(false)
  const [draftError, setDraftError] = useState<string>()
  const [name, setName] = useState(initial.name)
  const [servings, setServings] = useState(() => format(initial.servings))
  const [finished, setFinished] = useState(() => format(initial.weight))
  const [originalUrl, setOriginalUrl] = useState(initial.originalUrl)
  const [rows, setRows] = useState(() => makeRows(initial.ingredients))
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState<'create' | 'fill' | 'save'>()
  const log = useRef<{ requestId: string; time: string }>(undefined)
  const isPending = isBusy || !!pending
  const recipe = RECIPE.safeParse({
    kind: 'recipe',
    name,
    ...(originalUrl && { originalUrl }),
    servings: servings ? (parseQuantity(servings) ?? NaN) : undefined,
    weight: finished ? (parseQuantity(finished) ?? NaN) : undefined,
    ingredients: rows.map(row => row.food),
  }).data
  const missing = rows.filter(({ food }) => food.name.trim() && !NUTRITION.safeParse(food).success)
  const handleDraft = (input: RecipeDraft) => {
    setNeedsReview(!!input.needsReview)
    setName(input.name)
    setServings(format(input.servings))
    setFinished(format(input.weight))
    setOriginalUrl(input.originalUrl)
    setRows(makeRows(input.ingredients))
    setRevision(n => n + 1)
    setStarting(false)
    setDraftError(errorKey(input.error))
    setError(undefined)
  }
  const run = async (action: NonNullable<typeof pending>, task: () => Promise<void>) => {
    if (isPending) return
    setPending(action)
    setDraftError(undefined)
    setError(undefined)
    try {
      await task()
    } catch (error) {
      setError(errorKey(error instanceof Error ? error.message : '') ?? 'error.failed')
    } finally {
      setPending(undefined)
    }
  }
  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!text.trim()) return
    if (text.length > 12000) return setError('recipe.tooLong')
    void run('create', async () =>
      handleDraft(await api<RecipeDraft>('/recipes/draft', 'POST', { text })),
    )
  }
  if (isStarting) {
    return (
      <Sheet
        key="start"
        title={t('library.recipe')}
        isBusy={isPending}
        onBack={onBack}
        onClose={onClose}
      >
        <form className="grid gap-3" onSubmit={handleCreate}>
          <label className="font-semibold">
            {t('recipe.prompt')}
            <textarea
              required
              ref={field => {
                if (field) {
                  field.autofocus = true
                }
              }}
              rows={4}
              disabled={isPending}
              value={text}
              className="mt-2 block w-full resize-y rounded-lg border border-[#ccc6b6] bg-white p-3 text-base font-normal"
              placeholder={t('recipe.hint')}
              onChange={event => {
                setText(event.target.value)
                setError(undefined)
              }}
            />
          </label>
          {error && (
            <p role="alert" className="mt-0">
              {t(error)}
            </p>
          )}
          <button className="save" disabled={isPending || !text.trim()}>
            {t(isPending ? 'ai.loading' : 'recipe.create')}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              handleDraft({
                kind: 'recipe',
                name: '',
                ingredients: [{ name: '', isPer100: false }],
              })
            }
          >
            {t('log.manual')}
          </button>
          <p className="mt-0">{t('recipe.notice')}</p>
        </form>
      </Sheet>
    )
  }
  const hasMissingAmounts =
    needsReview && missing.some(({ food }) => !normalizeIngredient(food).weight)
  const handleFill = () => {
    const ingredients = missing.map(({ food }) => normalizeIngredient(food))
    if (ingredients.some(food => !DRAFT_INGREDIENT.safeParse(food).success)) {
      return setError('editor.invalid')
    }
    void run('fill', async () => {
      const result = await api<Pick<RecipeDraft, 'ingredients' | 'error'>>(
        '/recipes/nutrition',
        'POST',
        { ingredients },
      )
      if (result.ingredients.length !== missing.length) throw Error('estimateFailed')
      let nextId = Math.max(...rows.map(row => row.id))
      setRows(
        rows.map(row => {
          const index = missing.indexOf(row)
          return index < 0 ? row : { id: ++nextId, food: result.ingredients[index] }
        }),
      )
      setError(errorKey(result.error))
    })
  }
  const handleScale = () => {
    if (!recipe) return setError('editor.invalid')
    const scaled = scaleRecipe(recipe, 2)
    if (!scaled) return setError('recipe.scaleError')
    handleDraft({ ...scaled, needsReview })
  }
  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!recipe) return setError('editor.invalid')
    const shouldLog = (event.nativeEvent as SubmitEvent).submitter?.id === 'log-serving'
    void run('save', async () => {
      if (!shouldLog) return onSave(recipe)
      log.current ??= {
        requestId: crypto.randomUUID(),
        time: new Date().toTimeString().slice(0, 5),
      }
      const meal = await api<Meal>('/library/save-log', 'POST', {
        input: recipe,
        id,
        date,
        ...log.current,
      })
      onLog(meal)
      onClose()
    })
  }
  const handleRemove = () => {
    if (window.confirm(t('editor.confirm', { name: initial.name }))) {
      void run('save', onRemove)
    }
  }
  const canLog = !!recipe?.servings && NUTRITION.safeParse(portion(recipe, 'servings', 1)).success
  const originalText = text && !originalUrl && (
    <details open={needsReview}>
      <summary className="min-h-11 py-3 text-sm text-clay">{t('recipe.input')}</summary>
      <p className="mt-0 pb-2 wrap-anywhere whitespace-pre-wrap">{text}</p>
    </details>
  )
  return (
    <Sheet
      key="review"
      title={t(id ? 'log.edit' : 'library.recipe')}
      isBusy={isPending}
      onBack={
        !id
          ? () => {
              setStarting(true)
              setError(undefined)
            }
          : onBack
      }
      onClose={onClose}
    >
      <form onSubmit={handleSave}>
        <fieldset disabled={isPending} className="grid min-w-0 gap-3">
          {draftError && (
            <p className="mt-0" role="alert">
              {t(draftError)}
            </p>
          )}
          {needsReview && (
            <div>
              <p role="status" className="mt-0 font-semibold text-ink">
                {t('recipe.review')}
              </p>
              {originalText}
            </div>
          )}
          <input
            aria-label={t('editor.recipe')}
            placeholder={t('editor.recipe')}
            autoFocus={!name}
            required
            pattern=".*\S.*"
            aria-invalid={name.length > 500}
            value={name}
            onChange={event => setName(event.target.value)}
          />
          {name.length > 500 && (
            <p className="mt-0" role="alert">
              {t('recipe.titleLimit')}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-1">
            <label className="flex items-center gap-2">
              {t('library.servings')}
              <input
                aria-label={t('editor.servings')}
                className="w-19"
                inputMode="decimal"
                aria-invalid={!!servings && !AMOUNT.safeParse(parseQuantity(servings)).success}
                value={servings}
                onChange={event => setServings(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="text-sm font-semibold text-clay"
              disabled={!recipe}
              onClick={handleScale}
            >
              {t('recipe.double')}
            </button>
          </div>
          {recipe?.servings && (
            <div aria-live="polite">
              <b>{t('editor.serving')}</b>
              <NutritionSummary values={portion(recipe, 'servings', 1)} />
            </div>
          )}
          <section>
            {rows.map((row, index) => (
              <RecipeIngredient
                key={revision + '-' + row.id}
                food={row.food}
                index={index}
                shouldFocus={index > 0 && !row.food.name}
                onChange={food =>
                  setRows(rows.map(item => (item === row ? { ...row, food } : item)))
                }
                onRemove={() => setRows(rows.filter(item => item !== row))}
              />
            ))}
            {rows.length < 30 ? (
              <button
                type="button"
                className="flex items-center gap-1 text-clay"
                onClick={() =>
                  setRows([
                    ...rows,
                    {
                      id: Math.max(-1, ...rows.map(row => row.id)) + 1,
                      food: { name: '', isPer100: false },
                    },
                  ])
                }
              >
                <Plus size={18} />
                {t('editor.add')}
              </button>
            ) : (
              <p>{t('recipe.limit')}</p>
            )}
            {hasMissingAmounts && <p className="mt-0 mb-2">{t('recipe.enterAmounts')}</p>}
            {missing.length > 0 && (
              <button
                className="secondary w-full"
                type="button"
                disabled={hasMissingAmounts}
                onClick={handleFill}
              >
                {t(pending === 'fill' ? 'ai.loading' : 'recipe.fill')}
              </button>
            )}
          </section>
          {!needsReview && originalText}
          {originalUrl && (
            <a
              className="flex min-h-11 items-center text-clay underline"
              href={originalUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t('recipe.source')}
            </a>
          )}
          <details>
            <summary className="min-h-11 py-3 text-sm text-clay">
              {t('editor.batch')} · {t('recipe.weight')}
            </summary>
            {recipe && <NutritionSummary values={portion(recipe, 'whole', 1)} />}
            <label className="my-2">
              {t('editor.finished')}
              <input
                inputMode="decimal"
                aria-invalid={!!finished && !AMOUNT.safeParse(parseQuantity(finished)).success}
                value={finished}
                onChange={event => setFinished(event.target.value)}
              />
            </label>
            <p className="mt-0">{t('editor.yieldHint')}</p>
            {recipe?.weight && (
              <>
                <b>{t('editor.hundred')}</b>
                <NutritionSummary values={portion(recipe, 'g', 100)} />
              </>
            )}
          </details>
          {error && (
            <p className="mt-0" role="alert">
              {t(error)}
            </p>
          )}
          {!servings && <p className="mt-0">{t('recipe.missing')}</p>}
          {canLog && (
            <>
              <time className="text-center" dateTime={date}>
                {new Date(date + 'T00:00').toLocaleDateString(i18n.language, { dateStyle: 'long' })}
              </time>
              <button className="save" id="log-serving">
                {t('recipe.log')}
              </button>
            </>
          )}
          <button className={clsx(!canLog && 'save')}>{t('recipe.save')}</button>
          {id && (
            <button className="text-danger" type="button" onClick={handleRemove}>
              {t('log.delete')}
            </button>
          )}
        </fieldset>
      </form>
    </Sheet>
  )
}
