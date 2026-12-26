import { useTranslation } from 'react-i18next'

import { MACROS } from '../../../shared/meals'

import type { Meal } from '../../../shared/model'

type NutritionSummaryProps = { values: Pick<Meal, 'calories' | (typeof MACROS)[number]> }

export const NutritionSummary = ({ values }: NutritionSummaryProps) => {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex flex-wrap gap-x-3 text-sm text-muted tabular-nums">
      <b className="text-ink">
        {t('day.kcal', { value: values.calories.toLocaleString(i18n.language) })}
      </b>
      {MACROS.map(key => (
        <span key={key}>
          {t('day.' + key)} {values[key].toLocaleString(i18n.language)} g
        </span>
      ))}
    </div>
  )
}
