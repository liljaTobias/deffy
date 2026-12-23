import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MACROS, scale } from '../../../shared/meals'

import type { Food } from '../../../shared/model'
import type { ChangeEvent } from 'react'

const NUTRIENTS = ['calories', ...MACROS] as const

type FoodEditorProps = {
  food: Food
  onChange: (food: Food) => void
  onRemove?: () => void
}

export const FoodEditor = ({ food, onChange, onRemove }: FoodEditorProps) => {
  const { t, i18n } = useTranslation()
  const format = (n: number) => n.toLocaleString(i18n.language, { useGrouping: false })
  const [base, setBase] = useState(food)
  const [portion, setPortion] = useState(() => format(food.amount))
  const [overrides, setOverrides] = useState<Record<string, string>>({})

  const handlePortionChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value
    setPortion(raw)
    const amount = Number(raw.replace(',', '.'))
    const isValid = amount > 0 && amount <= 99999
    event.target.setCustomValidity(isValid ? '' : t('ai.amount'))
    if (isValid) {
      setOverrides({})
      onChange({ ...scale(base, amount), name: food.name, uncertain: false })
    }
  }

  const handleNutrientChange = (
    key: (typeof NUTRIENTS)[number],
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const raw = event.target.value
    setOverrides({ ...overrides, [key]: raw })
    if (!event.target.validity.valid) return
    const next = { ...food, [key]: Number(raw.replace(',', '.')) }
    setBase(next)
    onChange(next)
  }

  return (
    <fieldset className="min-w-0 border-t border-line pt-3.5 [&_input]:min-w-0">
      <div className="flex items-center gap-2">
        <input
          aria-label={t('ai.food')}
          value={food.name}
          maxLength={120}
          required
          pattern=".*\S.*"
          onChange={event => onChange({ ...food, name: event.target.value })}
        />
        {onRemove && (
          <button
            type="button"
            className="text-danger"
            onClick={onRemove}
            aria-label={t('ai.remove', { name: food.name })}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <label className="my-2.5 flex items-center justify-between gap-2 [&_input]:w-[46%]">
        {t('ai.portion')} ({food.unit})
        <input
          required
          inputMode="decimal"
          pattern="[0-9]{1,5}([.,][0-9]{1,2})?"
          value={portion}
          onChange={handlePortionChange}
        />
      </label>
      {food.uncertain && <p className="my-1 text-[#90522f]">{t('ai.uncertain')}</p>}
      <div className="grid grid-cols-2 gap-2 [&_label]:grid [&_label]:content-end">
        {NUTRIENTS.map(key => (
          <label key={key}>
            {key === 'calories' ? t('log.calories') : t('day.' + key) + ' (g)'}
            <input
              required
              inputMode={key === 'calories' ? 'numeric' : 'decimal'}
              pattern={key === 'calories' ? '[0-9]{1,6}' : '[0-9]{1,5}([.,][0-9]{1,2})?'}
              value={overrides[key] ?? format(food[key])}
              onChange={event => handleNutrientChange(key, event)}
            />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
