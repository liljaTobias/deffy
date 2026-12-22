import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { macros } from '../shared/meals'
import type { Food, Goals, Meal } from '../shared/model'
import { KeySettings, Review } from './Estimate'
import { Language } from './Language'
import { api } from './api'

function showDialog(dialog: HTMLDialogElement) {
  dialog.showModal()
  return () => dialog.close()
}

function Sheet({ title, busy, close, children }: {
  title: string, busy: boolean, close: () => void, children: ReactNode
}) {
  const { t } = useTranslation()
  return <dialog ref={showDialog} closedby={busy ? "none" : "closerequest"} aria-labelledby="sheet-title" onCancel={event => {
    if (busy) event.preventDefault()
    else close()
  }}>
    <div className="flex items-center justify-between">
      <h2 id="sheet-title">{title}</h2>
      <button disabled={busy} aria-label={t('settings.close')} onClick={close}><X /></button>
    </div>
    {children}
  </dialog>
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

function readNutrition(form: FormData) {
  const value = (key: string) => Number(String(form.get(key)).replace(',', '.'))
  return { calories: value('calories'), protein: value('protein'), carbs: value('carbs'), fat: value('fat') }
}

export function MealForm({ editing, date, draft, setDraft, saved, deleting, close }: {
  editing?: Meal, date: string, draft: string, setDraft: (value: string) => void,
  saved: (meal: Meal) => void, deleting: boolean, close: () => void
}) {
  const { t } = useTranslation()
  const [foods, setFoods] = useState<Food[] | undefined>(editing?.items)
  const [title, setTitle] = useState(editing?.name ?? '')
  const [estimating, setEstimating] = useState(false)
  const [estimateError, setEstimateError] = useState('')
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = deleting || pending || estimating
  const describing = !editing && !foods

  async function estimate() {
    if (busy) return
    setEstimating(true)
    setEstimateError('')
    setFailed(false)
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
    if (busy) return
    const form = new FormData(event.currentTarget)
    const data = {
      ...(foods ? { items: foods } : readNutrition(form)),
      name: describing ? draft : title, date, time: form.get('time')
    }
    setPending(true)
    setFailed(false)
    try {
      const meal = editing
        ? await api<Meal>('/meals/' + editing.id, 'PATCH', data)
        : await api<Meal>('/meals', 'POST', data)
      saved(meal)
      if (!editing) setDraft('')
      close()
    } catch { setFailed(true) }
    finally { setPending(false) }
  }

  return <Sheet title={t(editing ? 'log.edit' : 'log.add')} busy={busy} close={close}>
    <form onSubmit={save} className="grid gap-4">
      <input required name="name" maxLength={500} pattern=".*\S.*" aria-label={t('log.entry')}
        value={describing ? draft : title} disabled={busy}
        onChange={event => (describing ? setDraft : setTitle)(event.target.value)} />
      {describing && <>
        <button type="button" className="secondary estimate" onClick={estimate} disabled={busy || !draft.trim()}>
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
      {!editing && foods && <button type="button" className="secondary" disabled={busy} onClick={() => setFoods(undefined)}>{t('ai.back')}</button>}
      <button disabled={busy} className="save">{t('log.save')}</button>
    </form>
    {failed && <p role="alert">{t('error.failed')}</p>}
  </Sheet>
}

export function SettingsForm({ goals, setGoals, username, signOut, deleting, close }: {
  goals: Goals, setGoals: (goals: Goals) => void, username: string, signOut: () => void, deleting: boolean, close: () => void
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const busy = deleting || pending

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const nutrition = readNutrition(form)
    if (Object.entries(nutrition).some(([key, n]) => form.get(key) && n === 0)) {
      setError('positive')
      return
    }
    const goals = {
      calories: nutrition.calories || null, protein: nutrition.protein || null,
      carbs: nutrition.carbs || null, fat: nutrition.fat || null
    }
    setPending(true)
    setError('')
    try {
      await api('/settings', 'PUT', { goals })
      setGoals(goals)
      close()
    } catch { setError('failed') }
    finally { setPending(false) }
  }

  async function logout() {
    if (busy) return
    setPending(true)
    setError('')
    try {
      await api('/auth/logout', 'POST', {})
      signOut()
    } catch { setError('failed') }
    finally { setPending(false) }
  }

  return <Sheet title={t('settings.title')} busy={busy} close={close}>
    <div className="grid gap-5">
      <form onSubmit={save} className="grid gap-3">
        <h3 className="font-semibold">{t('settings.goals')}</h3>
        <p className="hint">{t('settings.hint')}</p>
        <NutritionFields values={goals} optional />
        {error === 'positive' && <p role="alert">{t('error.positive')}</p>}
        <button disabled={busy} className="save">{t('settings.save')}</button>
      </form>
      <KeySettings />
      <Language persist />
      <div className="flex items-center justify-between gap-3">
        <b className="wrap-anywhere">{username}</b>
        <button className="secondary shrink-0" disabled={busy} onClick={logout}>{t('auth.logout')}</button>
      </div>
    </div>
    {error === 'failed' && <p role="alert">{t('error.failed')}</p>}
  </Sheet>
}
