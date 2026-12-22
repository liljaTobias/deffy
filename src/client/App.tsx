import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Apple, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Coffee,
  Salad, Settings2, Soup, Utensils, X
} from 'lucide-react'
import { macros, totals } from '../shared/meals'

import type { Food, Goals, Meal } from '../shared/model'
import { KeySettings, Review } from './Estimate'
import { Language } from './Language'
import { api } from './api'

const icons = { apple: Apple, coffee: Coffee, salad: Salad, bowl: Soup, meal: Utensils }

function Scale({ fraction }: { fraction: number }) {
  return (
    <svg viewBox="0 0 360 184" aria-hidden="true">
      {Array.from({ length: 61 }, (_, i) => (
        <line key={i} x1="180" x2="180" y1="5" y2={i % 5 ? 29 : 38}
          transform={`rotate(${i * 3 - 90} 180 180)`}
          stroke={i < Math.round(61 * fraction) ? 'var(--clay)' : 'var(--line)'}
          strokeWidth="4.5" strokeLinecap="round" />
      ))}
    </svg>
  )
}

function Progress({ meals, goals, configure }: { meals: Meal[], goals: Goals, configure: () => void }) {
  const { t, i18n } = useTranslation()
  const total = totals(meals)
  const remaining = goals.calories === null ? total.calories : goals.calories - total.calories
  const kcal = (amount: number) => t('day.kcal', { value: amount.toLocaleString(i18n.language) })
  return (
    <section className="progress">
      <div className="gauge">
        <Scale fraction={goals.calories ? total.calories / goals.calories : 0} />
        <h1 aria-live="polite">
          <strong className={Math.abs(remaining) >= 10000 ? "large" : Math.abs(remaining) >= 1000 ? "four" : ""}>{Math.abs(remaining).toLocaleString(i18n.language)}</strong>
          {t(!goals.calories ? 'day.intake' : remaining < 0 ? 'day.over' : 'day.remaining')}
        </h1>
      </div>
      {goals.calories ? <div className="totals flex justify-center">
        <span>{t('day.consumed')} <b>{kcal(total.calories)}</b></span>
        <span>{t('day.goal')} <b>{kcal(goals.calories)}</b></span>
      </div> : <button className="set-goals" onClick={configure}>{t('day.set')}</button>}
      <div className="macros">
        {macros.map(key => (
          <div className={key} key={key}>
            <div className="macro-label flex justify-between">
              <b>{t('day.' + key)}</b>
              <span><b>{total[key].toLocaleString(i18n.language)}</b>{goals[key] && ' / ' + goals[key].toLocaleString(i18n.language)} g</span>
            </div>
            {goals[key] && <div className="track"><div style={{ width: Math.min(100, total[key] / goals[key] * 100) + '%' }} /></div>}
          </div>
        ))}
      </div>
    </section>
  )
}

function MealRow({ meal, edit, remove }: { meal: Meal, edit: () => void, remove: () => void }) {
  const { t, i18n } = useTranslation()
  const name = meal.name.toLowerCase()
  const icon = /kaffe|coffee|latte/.test(name) ? 'coffee'
    : /sallad|salad/.test(name) ? 'salad'
    : /gröt|porridge|soppa|soup/.test(name) ? 'bowl'
    : /äpple|apple/.test(name) ? 'apple' : 'meal'
  const Icon = icons[icon]
  const time = new Date('2000-01-01T' + meal.time)
  return (
    <details>
      <summary>
        <span className={'food-icon ' + icon}><Icon size={23} /></span>
        <span className="min-w-0 flex-1">
          <b className="wrap-anywhere">{meal.name}</b>
          <time className="block">{time.toLocaleTimeString(i18n.language, { timeStyle: 'short' })}</time>
        </span>
        <span className="energy">{t('day.kcal', { value: meal.calories.toLocaleString(i18n.language) })}</span>
        <ChevronDown size={17} />
      </summary>
      <div className="breakdown flex flex-wrap gap-x-4">
        {macros.map(key => <span key={key}>{t('day.' + key)} {meal[key].toLocaleString(i18n.language)} g</span>)}
        {meal.items && <div className="w-full mt-2">
          <b>{t('ai.title')}</b>
          {meal.items.map((item, index) => <div key={index} className="flex justify-between gap-2">
            <span className="wrap-anywhere">{item.name} · {item.amount.toLocaleString(i18n.language)} {item.unit}</span>
            <span className="shrink-0">{t('day.kcal', { value: item.calories.toLocaleString(i18n.language) })}</span>
          </div>)}
        </div>}
        <div className="flex w-full gap-4">
          <button className="edit" onClick={edit}>{t('log.edit')}</button>
          <button className="delete" onClick={remove}>{t('log.delete')}</button>
        </div>
      </div>
    </details>
  )
}

function NutritionFields({ values, optional = false }: { values?: Goals, optional?: boolean }) {
  const { t, i18n } = useTranslation()
  return <>
    <label>{t('log.calories')}
      <input required={!optional} name="calories" defaultValue={values?.calories ?? ''} inputMode="numeric" pattern="[0-9]{1,6}" />
    </label>
    <div className="nutrition-fields grid grid-cols-3 gap-2">
      {macros.map(key => <label key={key}>{t('day.' + key)} (g)
        <input required={!optional} name={key} inputMode="decimal" pattern="[0-9]{1,5}([.,][0-9]{1,2})?"
          defaultValue={values?.[key]?.toLocaleString(i18n.language, { useGrouping: false }) ?? ''} />
      </label>)}
    </div>
  </>
}

export default function Dashboard({ username, initialGoals, signOut }: {
  username: string, initialGoals: Goals, signOut: () => void
}) {
  const { t, i18n } = useTranslation()
  const [offset, setOffset] = useState(0)
  const [day, setDay] = useState<{ date: string, meals: Meal[] }>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [pending, setPending] = useState(false)
  const [sheetError, setSheetError] = useState(false)
  const [draft, setDraft] = useState('')
  const sheet = useRef<HTMLDialogElement>(null)
  const [goals, setGoals] = useState(initialGoals)
  const [mode, setMode] = useState<'add' | 'edit' | 'settings'>()
  const [editing, setEditing] = useState<Meal>()
  const [foods, setFoods] = useState<Food[]>()
  const [title, setTitle] = useState('')
  const [estimating, setEstimating] = useState(false)
  const [estimateError, setEstimateError] = useState('')
  const [invalidGoal, setInvalidGoal] = useState(false)
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const key = date.toLocaleDateString('sv-SE')
  const meals = day?.date === key ? day.meals : undefined

  useEffect(() => {
    let active = true
    setFailed(false)
    setDay(undefined)
    api<Meal[]>('/meals?date=' + key).then(meals => {
      if (active) setDay({ date: key, meals })
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [key, attempt])

  const formatted = date.toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: offset && date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })

  function openSheet(next: 'add' | 'edit' | 'settings', meal?: Meal) {
    setSheetError(false)
    setInvalidGoal(false)
    setFoods(meal?.items)
    setTitle(meal?.name ?? draft)
    setEstimateError('')
    setEditing(meal)
    setMode(next)
    sheet.current?.showModal()
  }

  async function estimate() {
    setEstimating(true)
    setEstimateError('')
    setSheetError(false)
    try {
      const result = await api<{ name: string, items: Food[] }>('/meals/estimate', 'POST', { description: draft })
      setFoods(result.items)
      setTitle(result.name)
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      setEstimateError(['noSecret', 'missingKey', 'invalidKey', 'timeout', 'limited'].includes(code) ? code : 'estimateFailed')
    } finally { setEstimating(false) }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || estimating) return
    const form = new FormData(event.currentTarget)
    const value = (key: string) => Number(String(form.get(key)).replace(',', '.'))
    const nutrition = {
      calories: value('calories'), protein: value('protein'), carbs: value('carbs'), fat: value('fat')
    }
    setPending(true)
    setSheetError(false)
    try {
      if (mode === 'settings') {
        if (Object.entries(nutrition).some(([key, n]) => form.get(key) && n === 0)) {
          setInvalidGoal(true)
          return
        }
        setInvalidGoal(false)
        const goals = {
          calories: nutrition.calories || null, protein: nutrition.protein || null,
          carbs: nutrition.carbs || null, fat: nutrition.fat || null
        }
        await api('/settings', 'PUT', { goals })
        setGoals(goals)
      } else {
        if (!meals) return
        const data = { ...(foods ? { items: foods } : nutrition), name: title, date: key, time: form.get('time') }
        const saved = editing
          ? await api<Meal>('/meals/' + editing.id, 'PATCH', data)
          : await api<Meal>('/meals', 'POST', data)
        const next = [...meals.filter(meal => meal.id !== saved.id), saved]
        setDay({ date: key, meals: next.sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id) })
        if (!editing) setDraft('')
      }
      sheet.current?.close()
    } catch { setSheetError(true) }
    finally { setPending(false) }
  }

  async function remove(meal: Meal) {
    if (pending || !confirm(t('log.confirm', { name: meal.name }))) return
    setPending(true)
    try {
      await api('/meals/' + meal.id, 'DELETE', {})
      setDay(current => current && { ...current, meals: current.meals.filter(row => row.id !== meal.id) })
    } catch { alert(t('error.failed')) }
    finally { setPending(false) }
  }

  async function logout() {
    setPending(true)
    try {
      await api('/auth/logout', 'POST', {})
      signOut()
    } catch { setSheetError(true) }
    finally { setPending(false) }
  }

  return (
    <>
      <header className="flex items-center justify-between">
        <div className="brand">Deffy<span>.</span></div>
        <nav className="flex items-center">
          <button aria-label={t('day.previous')} onClick={() => setOffset(offset - 1)}><ChevronLeft /></button>
          <button className="date" onClick={() => setOffset(0)} aria-label={t('day.today')}>
            {offset === 0 && <b>{t('day.today')}, </b>}{formatted}
          </button>
          <button aria-label={t('day.next')} onClick={() => setOffset(offset + 1)}><ChevronRight /></button>
        </nav>
        <button aria-label={t('settings.title')} onClick={() => openSheet('settings')}><Settings2 /></button>
      </header>
      <main>
        {!meals ? (failed ? <div role="alert">{t('error.failed')}
          <button className="secondary" onClick={() => setAttempt(attempt + 1)}>{t('log.retry')}</button>
        </div> : <p role="status">{t('log.loading')}</p>) : <>
        <Progress meals={meals} goals={goals} configure={() => openSheet('settings')} />
        <section className="journal">
          <h2>{t('log.title')}</h2>
          {meals.length === 0 && <p className="py-8">{t('log.empty')}</p>}
          {meals.map(meal => <MealRow key={meal.id} meal={meal} edit={() => openSheet('edit', meal)} remove={() => remove(meal)} />)}
          <div className="composer">
            <form className="flex items-center" onSubmit={event => { event.preventDefault(); openSheet('add') }}>
              <Utensils size={20} />
              <input required maxLength={500} pattern=".*\S.*" value={draft} onChange={event => setDraft(event.target.value)}
                placeholder={t('log.entry')} aria-label={t('log.entry')} />
              <button aria-label={t('log.add')}><ArrowUp /></button>
            </form>
          </div>
        </section>
        </>}
      </main>
      <dialog onClose={() => setMode(undefined)} onCancel={event => { if (pending || estimating) event.preventDefault() }} ref={sheet} aria-labelledby="sheet-title">
        <div className="flex items-center justify-between">
          <h2 id="sheet-title">{t(mode === 'settings' ? 'settings.title' : editing ? 'log.edit' : 'log.add')}</h2>
          <button disabled={pending || estimating} aria-label={t('settings.close')} onClick={() => sheet.current?.close()}><X /></button>
        </div>
        {mode && (mode !== 'settings' ? (
          <form onSubmit={save} className="grid gap-4">
            <input required name="name" maxLength={500} pattern=".*\S.*" aria-label={t('log.entry')}
              value={title} disabled={estimating} onChange={event => {
                setTitle(event.target.value)
                if (!editing && !foods) setDraft(event.target.value)
              }} />
            {!editing && !foods && <>
              <button type="button" className="secondary estimate" onClick={estimate} disabled={estimating || !draft.trim()}>
                {t(estimating ? 'ai.loading' : estimateError ? 'log.retry' : 'ai.estimate')}
              </button>
              {estimateError && <p className="hint" role="alert">{t('ai.' + estimateError)}</p>}
              <p className="hint">{t('ai.manual')}</p>
            </>}
            <label>{t('log.time')}<input type="time" required name="time" defaultValue={editing?.time ?? new Date().toTimeString().slice(0, 5)} /></label>
            <fieldset hidden={!!foods} disabled={!!foods || estimating} className="grid gap-4">
              <NutritionFields values={editing} />
            </fieldset>
            {foods && <Review foods={foods} change={setFoods} />}
            {!editing && foods && <button type="button" className="secondary" onClick={() => {
              setFoods(undefined)
              setTitle(draft)
            }}>{t('ai.back')}</button>}
            <button disabled={pending || estimating} className="save">{t('log.save')}</button>
          </form>
        ) : (
          <div className="grid gap-5">
            <form onSubmit={save} className="grid gap-3">
              <h3 className="font-semibold">{t('settings.goals')}</h3>
              <p className="hint">{t('settings.hint')}</p>
              <NutritionFields values={goals} optional />
              {invalidGoal && <p role="alert">{t('error.positive')}</p>}
              <button disabled={pending} className="save">{t('settings.save')}</button>
            </form>
            <KeySettings />
            <Language persist />
            <div className="flex items-center justify-between gap-3">
              <b className="wrap-anywhere">{username}</b>
              <button className="secondary shrink-0" disabled={pending} onClick={logout}>{t('auth.logout')}</button>
            </div>
          </div>
        ))}
        {sheetError && <p role="alert">{t('error.failed')}</p>}
      </dialog>
    </>
  )
}
