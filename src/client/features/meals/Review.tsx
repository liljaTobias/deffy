import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MACROS, totals } from '../../../shared/meals'
import { FoodEditor } from './FoodEditor'

import type { Food } from '../../../shared/model'

type ReviewProps = { foods: Food[]; onChange: (foods: Food[]) => void }

export const Review = ({ foods, onChange }: ReviewProps) => {
  const { t, i18n } = useTranslation()
  const [ids, setIds] = useState(() => foods.map((_, i) => i))
  const total = totals(foods)
  const handleRemove = (position: number) => {
    setIds(ids.filter((_, index) => index !== position))
    onChange(foods.filter((_, index) => index !== position))
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2" aria-live="polite">
        <b>{t('ai.title')}</b>
        <b>{t('day.kcal', { value: total.calories.toLocaleString(i18n.language) })}</b>
      </div>
      <div className="flex flex-wrap gap-x-4 text-sm">
        {MACROS.map(key => (
          <span key={key}>
            {t('day.' + key)} {total[key].toLocaleString(i18n.language)} g
          </span>
        ))}
      </div>
      {foods.map((food, i) => (
        <FoodEditor
          key={ids[i]}
          food={food}
          onChange={next => onChange(foods.map((item, index) => (index === i ? next : item)))}
          onRemove={foods.length === 1 ? undefined : () => handleRemove(i)}
        />
      ))}
    </>
  )
}
