import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Apple, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Coffee,
  Salad, Settings2, Soup, Utensils
} from 'lucide-react'
import { macros, totals } from '../shared/meals'

import type { Goals, Meal } from '../shared/model'
import { MealForm, SettingsForm } from './Sheets'
import { useDay } from './useDay'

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

type Sheet = { mode: 'add' } | { mode: 'edit', meal: Meal } | { mode: 'settings' } | null

export default function Dashboard({ username, initialGoals, signOut }: {
  username: string, initialGoals: Goals, signOut: () => void
}) {
  const { t, i18n } = useTranslation()
  const [offset, setOffset] = useState(0)
  const [draft, setDraft] = useState('')
  const [goals, setGoals] = useState(initialGoals)
  const [sheet, setSheet] = useState<Sheet>(null)
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const key = date.toLocaleDateString('sv-SE')
  const { meals, failed, retry, update, remove, deleting } = useDay(key)
  const formatted = date.toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: offset && date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })

  function close() {
    setSheet(null)
  }

  async function deleteMeal(meal: Meal) {
    if (deleting || !confirm(t('log.confirm', { name: meal.name }))) return
    try { await remove(meal.id) }
    catch { alert(t('error.failed')) }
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
        <button aria-label={t('settings.title')} onClick={() => setSheet({ mode: 'settings' })}><Settings2 /></button>
      </header>
      <main>
        {!meals ? (failed ? <div role="alert">{t('error.failed')}
          <button className="secondary" onClick={retry}>{t('log.retry')}</button>
        </div> : <p role="status">{t('log.loading')}</p>) : <>
        <Progress meals={meals} goals={goals} configure={() => setSheet({ mode: 'settings' })} />
        <section className="journal">
          <h2>{t('log.title')}</h2>
          {meals.length === 0 && <p className="py-8">{t('log.empty')}</p>}
          {meals.map(meal => <MealRow key={meal.id} meal={meal} edit={() => setSheet({ mode: 'edit', meal })} remove={() => deleteMeal(meal)} />)}
          <div className="composer">
            <form className="flex items-center" onSubmit={event => { event.preventDefault(); setSheet({ mode: 'add' }) }}>
              <Utensils size={20} />
              <input required maxLength={500} pattern=".*\S.*" value={draft} onChange={event => setDraft(event.target.value)}
                placeholder={t('log.entry')} aria-label={t('log.entry')} />
              <button aria-label={t('log.add')}><ArrowUp /></button>
            </form>
          </div>
        </section>
        </>}
      </main>
      {sheet && (sheet.mode === 'settings'
        ? <SettingsForm goals={goals} setGoals={setGoals} username={username} signOut={signOut} deleting={deleting} close={close} />
        : <MealForm editing={sheet.mode === 'edit' ? sheet.meal : undefined} date={key}
            draft={draft} setDraft={setDraft} saved={update} deleting={deleting} close={close} />)}
    </>
  )
}
