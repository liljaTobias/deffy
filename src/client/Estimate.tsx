import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import type { Food } from '../shared/model'
import { macros, scale, totals } from '../shared/meals'
import { api } from './api'

export function KeySettings() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<{ enabled: boolean, saved: boolean }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    api<{ enabled: boolean, saved: boolean }>('/settings/api-key')
      .then(setStatus).catch(() => setError('error.failed'))
  }, [])

  async function update(key?: string) {
    if (!key && !confirm(t('ai.confirm'))) return
    setBusy(true)
    setError('')
    try {
      await api('/settings/api-key', key ? 'PUT' : 'DELETE', key ? { key } : {})
      setStatus({ enabled: !!status?.enabled, saved: !!key })
    } catch (error) {
      setError(error instanceof Error && error.message === 'invalidKey' ? 'ai.invalidKey' : 'error.failed')
    } finally { setBusy(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const key = String(new FormData(form).get('key'))
    form.reset()
    void update(key)
  }

  return <details className="key-settings">
    <summary>{t('ai.key')} {status?.saved && <span>{t('ai.saved')}</span>}</summary>
    {status?.enabled && <form onSubmit={submit} className="grid gap-3">
      <input type="password" name="key" required maxLength={503} autoComplete="off"
        placeholder="sk-…" aria-label={t('ai.key')} />
      <button className="secondary" disabled={busy}>{t(status.saved ? 'ai.replace' : 'ai.store')}</button>
    </form>}
    {status && !status.enabled && <p>{t('ai.noSecret')}</p>}
    {status?.saved && <button className="delete" disabled={busy} onClick={() => update()}>{t('ai.removeKey')}</button>}
    {error && <p role="alert">{t(error)}</p>}
  </details>
}

const nutrients = ['calories', ...macros] as const

function FoodEditor({ food, change, remove }: {
  food: Food, change: (food: Food) => void, remove?: () => void
}) {
  const { t, i18n } = useTranslation()
  const format = (n: number) => n.toLocaleString(i18n.language, { useGrouping: false })
  const [base, setBase] = useState(food)
  const [portion, setPortion] = useState(format(food.amount))
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  return <fieldset className="food-editor">
    <div className="flex items-center gap-2">
      <input aria-label={t('ai.food')} value={food.name} maxLength={120} required pattern=".*\S.*"
        onChange={event => change({ ...food, name: event.target.value })} />
      {remove && <button type="button" className="delete" onClick={remove}
        aria-label={t('ai.remove', { name: food.name })}><X size={18} /></button>}
    </div>
    <label className="portion">{t('ai.portion')} ({food.unit})
      <input required inputMode="decimal" pattern="[0-9]{1,5}([.,][0-9]{1,2})?" value={portion}
        onChange={event => {
          const raw = event.target.value
          setPortion(raw)
          const amount = Number(raw.replace(',', '.'))
          const valid = amount > 0 && amount <= 99999
          event.target.setCustomValidity(valid ? '' : t('ai.amount'))
          if (valid) {
            setOverrides({})
            change({ ...scale(base, amount), name: food.name, uncertain: false })
          }
        }} />
    </label>
    {food.uncertain && <p>{t('ai.uncertain')}</p>}
    <div className="food-values">
      {nutrients.map(key => <label key={key}>
        {key === 'calories' ? t('log.calories') : t('day.' + key) + ' (g)'}
        <input required inputMode={key === 'calories' ? 'numeric' : 'decimal'}
          pattern={key === 'calories' ? '[0-9]{1,6}' : '[0-9]{1,5}([.,][0-9]{1,2})?'}
          value={overrides[key] ?? format(food[key])}
          onChange={event => {
            const raw = event.target.value
            setOverrides({ ...overrides, [key]: raw })
            if (!event.target.validity.valid) return
            const next = { ...food, [key]: Number(raw.replace(',', '.')) }
            setBase(next)
            change(next)
          }} />
      </label>)}
    </div>
  </fieldset>
}

export function Review({ foods, change }: { foods: Food[], change: (foods: Food[]) => void }) {
  const { t, i18n } = useTranslation()
  const [ids, setIds] = useState(() => foods.map((_, i) => i))
  const total = totals(foods)
  return <>
    <div className="review-total" aria-live="polite">
      <b>{t('ai.title')}</b>
      <b>{t('day.kcal', { value: total.calories.toLocaleString(i18n.language) })}</b>
    </div>
    <div className="flex flex-wrap gap-x-4 text-sm">
      {macros.map(key => <span key={key}>{t('day.' + key)} {total[key].toLocaleString(i18n.language)} g</span>)}
    </div>
    {foods.map((food, i) => <FoodEditor key={ids[i]} food={food}
      change={next => change(foods.map((item, index) => index === i ? next : item))}
      remove={foods.length === 1 ? undefined : () => {
        setIds(ids.filter((_, index) => index !== i))
        change(foods.filter((_, index) => index !== i))
      }} />)}
  </>
}
