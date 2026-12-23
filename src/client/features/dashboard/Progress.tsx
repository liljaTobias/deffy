import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'

import { MACROS, totals } from '../../../shared/meals'
import { Scale } from './Scale'

import type { Goals, Meal } from '../../../shared/model'

type ProgressProps = {
  meals: Meal[]
  goals: Goals
  onConfigure: () => void
}

export const Progress = ({ meals, goals, onConfigure }: ProgressProps) => {
  const { t, i18n } = useTranslation()
  const total = totals(meals)
  const remaining = goals.calories === null ? total.calories : goals.calories - total.calories
  const amount = Math.abs(remaining)
  const balanceLabel = remaining < 0 ? 'day.over' : 'day.remaining'
  const kcal = (amount: number) => t('day.kcal', { value: amount.toLocaleString(i18n.language) })
  return (
    <section className="border-r border-line pr-[14%] stacked:border-r-0 stacked:border-b stacked:pr-0 stacked:pb-[30px]">
      <div className="@container relative m-auto max-w-[360px] stacked:max-w-[310px] phone:w-[78%]">
        <Scale fraction={goals.calories ? total.calories / goals.calories : 0} />
        <h1
          className="absolute inset-x-0 bottom-0 text-center text-[18px] font-[550] phone:text-[15px]"
          aria-live="polite"
        >
          <strong
            className={clsx(
              'block font-serif leading-[1.1] font-[520] tracking-[-0.04em]',
              amount >= 10000 && 'text-[13cqw]',
              amount >= 1000 && amount < 10000 && 'text-[19cqw]',
              amount < 1000 && 'text-[clamp(70px,8vw,96px)] phone:text-[min(17vw,72px)]',
            )}
          >
            {amount.toLocaleString(i18n.language)}
          </strong>
          {t(goals.calories ? balanceLabel : 'day.intake')}
        </h1>
      </div>
      {goals.calories ? (
        <div className="mt-7 mb-10 flex justify-center text-[15px] text-muted stacked:mt-[18px] stacked:mb-7 phone:text-[14px] [&_b]:ml-1 [&_b]:text-ink [&_span]:px-4 phone:[&_span]:px-2.5">
          <span>
            {t('day.consumed')} <b>{kcal(total.calories)}</b>
          </span>
          <span className="border-l border-[#cbc6b6]">
            {t('day.goal')} <b>{kcal(goals.calories)}</b>
          </span>
        </div>
      ) : (
        <button
          className="mx-auto mt-3.5 mb-[26px] rounded-xl px-3 font-semibold text-clay"
          onClick={onConfigure}
        >
          {t('day.set')}
        </button>
      )}
      <div className="grid gap-[23px] tabular-nums phone:grid-cols-3 phone:gap-3">
        {MACROS.map(key => (
          <div key={key}>
            <div className="flex justify-between phone:block">
              <b className="phone:block phone:text-[14px]">{t('day.' + key)}</b>
              <span className="text-[14px] text-muted">
                <b className="text-[16px] text-ink">{total[key].toLocaleString(i18n.language)}</b>
                {goals[key] && ' / ' + goals[key].toLocaleString(i18n.language)} g
              </span>
            </div>
            {goals[key] && (
              <div className="mt-2 h-[7px] rounded-md bg-line phone:h-[5px]">
                <div
                  className={clsx(
                    'h-full rounded-[inherit] motion-safe:transition-[width] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]',
                    key === 'protein' && 'bg-olive',
                    key === 'carbs' && 'bg-[#cf9137]',
                    key === 'fat' && 'bg-[#bc684e]',
                  )}
                  style={{ width: Math.min(100, (total[key] / goals[key]) * 100) + '%' }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
