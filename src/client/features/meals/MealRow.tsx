import { clsx } from 'clsx'
import {
  Apple,
  Bookmark,
  Coffee,
  PenLine,
  Repeat2,
  Trash2,
  Salad,
  Soup,
  Utensils,
  ChevronDown,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MACROS } from '../../../shared/meals'

import type { Meal } from '../../../shared/model'

const ICONS = { apple: Apple, coffee: Coffee, salad: Salad, bowl: Soup, meal: Utensils }

const getIcon = (name: string) => {
  if (/kaffe|coffee|latte/.test(name)) return 'coffee'
  if (/sallad|salad/.test(name)) return 'salad'
  if (/gröt|porridge|soppa|soup/.test(name)) return 'bowl'
  if (/äpple|apple/.test(name)) return 'apple'
  return 'meal'
}

type MealRowProps = {
  meal: Meal
  onBookmark: () => void
  onRepeat: () => void
  onEdit: () => void
  onRemove: () => void
}

export const MealRow = ({ meal, onBookmark, onRepeat, onEdit, onRemove }: MealRowProps) => {
  const { t, i18n } = useTranslation()
  const icon = getIcon(meal.name.toLowerCase())
  const Icon = ICONS[icon]
  const time = new Date('2000-01-01T' + meal.time)
  return (
    <details className="group">
      <summary className="flex items-center gap-4 py-[18px] phone:gap-2.5 phone:py-[13px]">
        <span
          className={clsx(
            'grid size-11 place-items-center rounded-full phone:size-[38px]',
            icon === 'coffee' && 'bg-[#eee3d7] text-[#815531]',
            icon === 'salad' && 'bg-[#e6ead5] text-[#586731]',
            icon === 'apple' && 'bg-[#f6e1d5] text-clay',
            (icon === 'meal' || icon === 'bowl') && 'bg-[#f4e7ca] text-[#966019]',
          )}
        >
          <Icon size={23} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="wrap-anywhere">{meal.name}</b>
          <time className="block tabular-nums">
            {time.toLocaleTimeString(i18n.language, { timeStyle: 'short' })}
          </time>
        </span>
        <span className="text-[15px] font-[550] tabular-nums phone:text-[14px]">
          {t('day.kcal', { value: meal.calories.toLocaleString(i18n.language) })}
        </span>
        <ChevronDown className="text-muted group-open:rotate-180" size={17} />
      </summary>
      <div className="flex flex-wrap gap-x-4 pb-4 pl-[60px] text-[14px] text-muted phone:pl-0">
        {MACROS.map(key => (
          <span key={key}>
            {t('day.' + key)} {meal[key].toLocaleString(i18n.language)} g
          </span>
        ))}
        {meal.items && (
          <div className="mt-2 w-full">
            <b>{t('ai.title')}</b>
            {meal.items.map((item, index) => (
              <div key={index} className="flex justify-between gap-2">
                <span className="wrap-anywhere">
                  {item.name} · {item.amount.toLocaleString(i18n.language)} {item.unit}
                </span>
                <span className="shrink-0">
                  {t('day.kcal', { value: item.calories.toLocaleString(i18n.language) })}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="flex w-full flex-wrap gap-1 [&_button]:flex [&_button]:gap-1.5 [&_button]:rounded-lg [&_button]:px-2 [&_button]:font-semibold">
          <button className="text-clay" onClick={onRepeat}>
            <Repeat2 size={18} />
            {t('log.repeatAction')}
          </button>
          <button className="text-ink" onClick={onEdit}>
            <PenLine size={17} />
            {t('log.edit')}
          </button>
          <button className="text-ink" onClick={onBookmark}>
            <Bookmark size={17} />
            {t('editor.save')}
          </button>
          <button className="ml-auto text-danger" onClick={onRemove}>
            <Trash2 size={17} />
            {t('log.delete')}
          </button>
        </div>
      </div>
    </details>
  )
}
