import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'

import type { Meal } from '../../../shared/model'

type RecentMealsProps = { onSelect: (meal: Meal) => void; onClose: () => void }

export const RecentMeals = ({ onSelect, onClose }: RecentMealsProps) => {
  const { t, i18n } = useTranslation()
  const [meals, setMeals] = useState<Meal[] | 'failed'>()

  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const loadMeals = async () => {
      try {
        setMeals(await api<Meal[]>('/meals/recent'))
      } catch {
        setMeals('failed')
      }
    }

    void loadMeals()
  }, [attempt])

  return (
    <Sheet title={t('log.recent')} onClose={onClose} isBusy={false}>
      {!meals && <p role="status">{t('log.loading')}</p>}
      {meals === 'failed' && (
        <div role="alert">
          {t('error.failed')}
          <button
            className="secondary"
            onClick={() => {
              setMeals(undefined)
              setAttempt(n => n + 1)
            }}
          >
            {t('log.retry')}
          </button>
        </div>
      )}
      {meals?.length === 0 && <p role="status">{t('log.noRecent')}</p>}
      {Array.isArray(meals) && (
        <ul>
          {meals.map(meal => (
            <li key={meal.id}>
              <button
                className="w-full justify-items-start rounded-none border-t border-line py-3 text-left"
                onClick={() => onSelect(meal)}
              >
                <b className="wrap-anywhere">{meal.name}</b>
                <span className="text-sm text-muted tabular-nums">
                  {new Date(meal.date + 'T00:00').toLocaleDateString(i18n.language)} · {meal.time} ·{' '}
                  {t('day.kcal', { value: meal.calories.toLocaleString(i18n.language) })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
