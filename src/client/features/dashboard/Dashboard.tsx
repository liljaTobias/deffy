import { ChevronLeft, ChevronRight, History, Plus, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Library } from '@/features/meals/Library'
import { MealForm } from '@/features/meals/MealForm'
import { MealRow } from '@/features/meals/MealRow'
import { RecentMeals } from '@/features/meals/RecentMeals'
import { SettingsForm } from '@/features/settings/SettingsForm'

import { Progress } from './Progress'
import { useDay } from './useDay'

import type { Goals, Meal } from '../../../shared/model'
import type { MealFormMode } from '@/features/meals/MealForm'

type Sheet =
  | MealFormMode
  | { mode: 'bookmark'; meal: Meal }
  | { mode: 'recent' }
  | { mode: 'settings' }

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
              <h2 className="mb-2.5">{t('log.title')}</h2>
              {meals.length === 0 && <p className="py-8">{t('log.empty')}</p>}
              {meals.map(meal => (
                <MealRow
                  key={meal.id}
                  meal={meal}
                  onBookmark={() => setSheet({ mode: 'bookmark', meal })}
                  onRepeat={() => setSheet({ mode: 'repeat', meal })}
                  onEdit={() => setSheet({ mode: 'edit', meal })}
                  onRemove={() => handleDeleteMeal(meal)}
                />
              ))}
              <button
                className="mx-auto mt-2 flex gap-2 px-4 text-sm font-semibold text-muted"
                onClick={() => setSheet({ mode: 'recent' })}
              >
                <History size={18} />
                {t('log.recent')}
              </button>
              <button
                className="save mx-auto mt-5 flex h-13 justify-center gap-2 rounded-full px-6 stacked:fixed stacked:inset-x-0 stacked:bottom-[calc(16px+env(safe-area-inset-bottom))] stacked:size-14 stacked:p-0 stacked:shadow-lg stacked:shadow-ink/20"
                onClick={() => setSheet({ mode: 'add' })}
              >
                <Plus size={26} />
                <span className="stacked:sr-only">{t('log.add')}</span>
              </button>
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
      {sheet?.mode === 'bookmark' && (
        <Library
          diary={sheet.meal}
          date={date}
          isDeleting={isDeleting}
          onSave={update}
          onClose={handleClose}
        />
      )}
      {sheet &&
        sheet.mode !== 'bookmark' &&
        sheet.mode !== 'settings' &&
        sheet.mode !== 'recent' && (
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
