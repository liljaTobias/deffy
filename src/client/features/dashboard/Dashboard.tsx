import { ArrowUp, ChevronLeft, ChevronRight, Settings2, Utensils } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MealForm } from '@/features/meals/MealForm'
import { MealRow } from '@/features/meals/MealRow'
import { RecentMeals } from '@/features/meals/RecentMeals'
import { SettingsForm } from '@/features/settings/SettingsForm'

import { Progress } from './Progress'
import { useDay } from './useDay'

import type { Goals, Meal } from '../../../shared/model'
import type { MealFormMode } from '@/features/meals/MealForm'

type Sheet = MealFormMode | { mode: 'recent' } | { mode: 'settings' }

type DashboardProps = {
  username: string
  initialGoals: Goals
  onSignOut: () => void
}

export const Dashboard = ({ username, initialGoals, onSignOut }: DashboardProps) => {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const [goals, setGoals] = useState(initialGoals)
  const [sheet, setSheet] = useState<Sheet>()
  const {
    date,
    formatted,
    offset,
    isToday,
    isNavigating,
    navigate,
    meals,
    hasFailed,
    handleRetry,
    update,
    remove,
    isDeleting,
  } = useDay()

  const handleClose = () => {
    setSheet(undefined)
  }

  const handleDeleteMeal = async (meal: Meal) => {
    if (isDeleting || !confirm(t('log.confirm', { name: meal.name }))) return
    try {
      await remove(meal.id)
    } catch {
      alert(t('error.failed'))
    }
  }

  return (
    <>
      <header className="relative flex h-[100px] items-center justify-between border-b border-line stacked:h-[76px] phone:h-[66px] phone:w-[94%]">
        <div className="brand text-[42px] phone:text-[30px]">
          Deffy<span className="text-clay">.</span>
        </div>
        <nav
          aria-busy={isNavigating}
          className="group absolute left-1/2 flex -translate-x-1/2 items-center phone:static phone:translate-none [&_svg]:w-[19px]"
        >
          <button aria-label={t('day.previous')} onClick={() => navigate(offset - 1)}>
            <ChevronLeft />
          </button>
          <button
            className="relative block min-w-[190px] rounded-xl text-[18px] phone:min-w-0 phone:text-[14px] tiny:text-[13px] tiny:leading-[1.15] tiny:[&_b]:hidden"
            onClick={() => navigate(0)}
            aria-label={t('day.today')}
          >
            {isToday && <b>{t('day.today')}, </b>}
            {formatted}
            <span className="absolute inset-x-1/4 bottom-0 h-0.5 bg-clay opacity-0 transition-opacity group-aria-busy:opacity-100 group-aria-busy:delay-300" />
          </button>
          <button aria-label={t('day.next')} onClick={() => navigate(offset + 1)}>
            <ChevronRight />
          </button>
        </nav>
        <button aria-label={t('settings.title')} onClick={() => setSheet({ mode: 'settings' })}>
          <Settings2 />
        </button>
      </header>
      <main
        inert={isNavigating}
        className="mt-[clamp(50px,9vh,105px)] grid grid-cols-[46%_54%] stacked:mt-8 stacked:block stacked:max-w-[540px] stacked:pb-[calc(116px+env(safe-area-inset-bottom))]"
      >
        {hasFailed && (
          <div role="alert">
            {t('error.failed')}
            <button className="secondary" onClick={handleRetry}>
              {t('log.retry')}
            </button>
          </div>
        )}
        {!meals && !hasFailed && <p role="status">{t('log.loading')}</p>}
        {meals && (
          <>
            <Progress
              meals={meals}
              goals={goals}
              onConfigure={() => setSheet({ mode: 'settings' })}
            />
            <section className="min-w-0 pl-[12%] stacked:pt-6 stacked:pl-0">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h2>{t('log.title')}</h2>
                <button
                  className="secondary text-sm font-semibold"
                  onClick={() => setSheet({ mode: 'recent' })}
                >
                  {t('log.repeat')}
                </button>
              </div>
              {meals.length === 0 && <p className="py-8">{t('log.empty')}</p>}
              {meals.map(meal => (
                <MealRow
                  key={meal.id}
                  meal={meal}
                  onEdit={() => setSheet({ mode: 'edit', meal })}
                  onRemove={() => handleDeleteMeal(meal)}
                />
              ))}
              <div className="mt-8 stacked:fixed stacked:bottom-0 stacked:left-0 stacked:w-full stacked:bg-paper stacked:px-[5%] stacked:pt-2.5 stacked:pb-[calc(14px+env(safe-area-inset-bottom))]">
                <form
                  className="flex items-center gap-3.5 rounded-[32px] border border-[#d5cdbc] bg-[#fffefa] py-[9px] pr-2.5 pl-5 text-muted focus-within:border-clay stacked:mx-auto stacked:max-w-[540px]"
                  onSubmit={event => {
                    event.preventDefault()
                    setSheet({ mode: 'add' })
                  }}
                >
                  <Utensils size={20} />
                  <input
                    className="min-w-0 flex-1 text-ink outline-none"
                    required
                    maxLength={500}
                    pattern=".*\S.*"
                    value={draft}
                    onChange={event => setDraft(event.target.value)}
                    placeholder={t('log.entry')}
                    aria-label={t('log.entry')}
                  />
                  <button className="save rounded-full" aria-label={t('log.add')}>
                    <ArrowUp />
                  </button>
                </form>
              </div>
            </section>
          </>
        )}
      </main>
      {sheet?.mode === 'recent' && (
        <RecentMeals onSelect={meal => setSheet({ mode: 'repeat', meal })} onClose={handleClose} />
      )}
      {sheet?.mode === 'settings' && (
        <SettingsForm
          goals={goals}
          onGoalsChange={setGoals}
          username={username}
          onSignOut={onSignOut}
          isDeleting={isDeleting}
          onClose={handleClose}
        />
      )}
      {sheet && sheet.mode !== 'settings' && sheet.mode !== 'recent' && (
        <MealForm
          {...sheet}
          date={date}
          draft={draft}
          onDraftChange={setDraft}
          onSave={update}
          isDeleting={isDeleting}
          onClose={handleClose}
        />
      )}
    </>
  )
}
