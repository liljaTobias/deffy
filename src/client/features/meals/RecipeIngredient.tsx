import clsx from 'clsx'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'

import {
  INGREDIENT,
  metricBasis,
  parseIngredient,
  parseQuantity,
  scaleIngredient,
} from '../../../shared/library'
import { MACROS } from '../../../shared/meals'

import type { DraftIngredient, Ingredient } from '../../../shared/library'

type RecipeIngredientProps = {
  food: DraftIngredient
  index: number
  shouldFocus: boolean
  onChange: (food: DraftIngredient) => void
  onRemove: () => void
}

const NUTRIENTS = ['calories', ...MACROS] as const

export const RecipeIngredient = ({
  food,
  index,
  shouldFocus,
  onChange,
  onRemove,
}: RecipeIngredientProps) => {
  const { t, i18n } = useTranslation()
  const format = (n?: number) =>
    n?.toLocaleString(i18n.language, { useGrouping: false, maximumFractionDigits: 8 }) ?? ''
  const [isOpen, setOpen] = useState(!food.name)
  const [isInline] = useState(food.uncertain)
  const [base, setBase] = useState(() => INGREDIENT.safeParse(food).data)
  const [raw, setRaw] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Ingredient[]>([])
  const label = t('editor.ingredient', { number: index + 1 })
  const unit = food.unit === 'pcs' && i18n.language === 'sv-SE' ? 'st' : (food.unit ?? 'g')
  const metric = metricBasis(unit)
  const basis = food.basisUnit ?? metric?.basisUnit ?? 'g'
  const isMismatched = food.isPer100 && metric && metric.basisUnit !== basis
  const hasValues = NUTRIENTS.some(key => food[key] !== undefined)
  const quantity = raw.weight ?? food.quantityText ?? format(food.weight)
  const ingredient = INGREDIENT.safeParse(food).data
  const Chevron = isOpen ? ChevronUp : ChevronDown

  useEffect(() => {
    if (!query || !isOpen) return
    let isActive = true
    const search = async () => {
      try {
        const results = await api<Ingredient[]>('/ingredients?q=' + encodeURIComponent(query))
        if (isActive) {
          setMatches(results)
        }
      } catch {
        if (isActive) {
          setMatches([])
        }
      }
    }
    const timer = setTimeout(search, 180)
    return () => {
      isActive = false
      clearTimeout(timer)
    }
  }, [query, isOpen])

  const replace = (next: DraftIngredient) => {
    setRaw({})
    setBase(INGREDIENT.safeParse(next).data)
    setQuery('')
    setMatches([])
    onChange(next)
  }
  const handleName = (name: string) => {
    const parsed = parseIngredient(name)
    const { weight, quantityText, unit } = food
    if (parsed.weight) {
      replace({ name, isPer100: false })
    } else {
      replace({ name, weight, quantityText, unit, isPer100: false })
    }
    setQuery(parsed.name)
  }
  const entered = food.weight ? food : parseIngredient(food.name)
  const selectedUnit = entered.unit ?? food.unit ?? (food.weight ? 'g' : undefined)
  const compatible = selectedUnit ? metricBasis(selectedUnit) : undefined
  const suggestions = matches.filter(match => !selectedUnit || compatible?.basisUnit === match.unit)
  const handleMatch = (match: Ingredient) => {
    replace({
      ...match,
      unit: selectedUnit ?? match.unit,
      ...compatible,
      weight: entered.weight ?? match.weight,
      quantityText: entered.quantityText,
    })
  }
  const handleAmount = (value: string) => {
    const clean = value.trim()
    const text =
      unit && clean.toLowerCase().endsWith(unit.toLowerCase())
        ? clean.slice(0, -unit.length).trim()
        : clean
    const weight = value ? (parseQuantity(text) ?? NaN) : undefined
    const next = weight && base ? scaleIngredient(base, weight) : { ...food, weight }
    const rawWeight = weight && text !== clean ? text : value
    setRaw(base ? { weight: rawWeight } : { ...raw, weight: rawWeight })
    onChange({
      ...next,
      quantityText: weight && !/^[\d.,]+$/.test(text) ? text : undefined,
      uncertain: !metric && food.isPer100 && food.uncertain,
    })
  }
  const handleUnit = (unit: string) => {
    if (hasValues && !food.isPer100) {
      if (!window.confirm(t('recipe.clearWarning'))) return
      replace({
        name: food.name,
        weight: food.weight,
        quantityText: food.quantityText,
        unit,
        isPer100: false,
      })
      return
    }
    const next = metricBasis(unit)
    replace({
      ...food,
      unit,
      basisUnit: food.isPer100 ? basis : undefined,
      conversion: food.isPer100 ? next?.conversion : undefined,
    })
  }
  const handleBasis = (value: string) => {
    const isPer100 = value !== 'amount'
    let next = food
    if (hasValues) {
      const conversion = metric?.conversion ?? food.conversion
      if (ingredient && conversion && (!isPer100 || metric)) {
        const labelWeight = 100 / conversion
        const scaled = scaleIngredient(
          { ...ingredient, isPer100: false, weight: isPer100 ? ingredient.weight : labelWeight },
          isPer100 ? labelWeight : ingredient.weight,
        )
        next = { ...scaled, weight: food.weight, quantityText: food.quantityText }
      } else {
        if (!window.confirm(t('recipe.clearWarning'))) return
        next = { name: food.name, unit, weight: food.weight, quantityText: food.quantityText }
      }
    }
    replace({
      ...next,
      isPer100,
      basisUnit: isPer100 ? (value as 'g' | 'ml') : undefined,
      conversion: isPer100 ? metric?.conversion : undefined,
    })
  }
  const handleValue = (key: (typeof NUTRIENTS)[number] | 'conversion', value: string) => {
    const number = /^[0-9]+([.,][0-9]+)?$/.test(value) ? Number(value.replace(',', '.')) : NaN
    const next = { isPer100: false, ...food, [key]: value ? number : undefined }
    if (key === 'conversion') {
      next.uncertain = false
    } else {
      if (next.isEstimated) {
        next.hasEstimates = true
      }
      next.isEstimated = false
    }
    setRaw({ ...raw, [key]: value })
    setBase(INGREDIENT.safeParse(next).data)
    onChange(next)
  }
  const amount = (
    <input
      required
      className={clsx(isInline && 'w-21')}
      aria-label={(food.name || label) + ' · ' + t('ai.portion')}
      inputMode="decimal"
      value={quantity}
      aria-invalid={!!quantity && !food.weight}
      onChange={event => handleAmount(event.target.value)}
    />
  )
  return (
    <fieldset className="min-w-0 border-b border-line tabular-nums">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex min-h-13 min-w-0 flex-1 items-center gap-2 rounded-none py-1 text-left"
          aria-expanded={isOpen}
          onClick={() => setOpen(!isOpen)}
        >
          <span className="min-w-0 flex-1 wrap-anywhere">
            {food.name || label}
            {food.uncertain && !!food.weight && (
              <small className="block text-danger">{t('recipe.uncertain')}</small>
            )}
            {!ingredient && food.name && (
              <small className="block text-danger">
                {t(isInline && !food.weight ? 'recipe.enterAmount' : 'recipe.incomplete')}
              </small>
            )}
          </span>{' '}
          {!isInline && !isOpen && !!food.weight && (
            <b className="max-w-[48%] wrap-anywhere">
              {quantity} {unit}
            </b>
          )}
          <Chevron size={16} />
        </button>
        {isInline && (
          <div className="flex max-w-[50%] items-center gap-2">
            {amount}
            <span className="wrap-anywhere">{unit}</span>
          </div>
        )}
      </div>
      {isOpen && (
        <div className="grid min-w-0 gap-3 pb-3">
          <div className="flex items-end gap-2">
            <label className="min-w-0 grow">
              {label}
              <input
                required
                autoFocus={shouldFocus}
                aria-invalid={food.name.length > 120}
                value={food.name}
                pattern=".*\S.*"
                placeholder={t('recipe.example')}
                onChange={event => handleName(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="text-danger"
              aria-label={t('ai.remove', { name: label })}
              onClick={onRemove}
            >
              <X size={18} />
            </button>
          </div>
          {food.name.length > 120 && (
            <p className="mt-0" role="alert">
              {t('recipe.ingredientLimit')}
            </p>
          )}
          {suggestions.length > 0 && (
            <ul aria-label={t('recipe.suggestions')}>
              {suggestions.map((match, i) => (
                <li key={i}>
                  <button
                    type="button"
                    className="w-full justify-items-start rounded-none border-b border-line text-left wrap-anywhere"
                    onClick={() => handleMatch(match)}
                  >
                    {match.name}
                    <small className="text-muted">
                      {t(match.isEstimated ? 'recipe.estimated' : 'recipe.personal')} ·{' '}
                      {match.calories} kcal / 100 {match.unit}
                      {match.hasEstimates && ' · ' + t('recipe.mixed')}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 items-end gap-2">
            {!isInline && (
              <label>
                {t('ai.portion')}
                {amount}
              </label>
            )}
            <label>
              {t('recipe.unit')}
              <input
                required
                aria-invalid={!!isMismatched}
                value={unit}
                onChange={event => handleUnit(event.target.value)}
              />
            </label>
          </div>
          {isMismatched && (
            <div>
              <p className="mt-0" role="alert">
                {t('recipe.unitMismatch', { basis })}
              </p>
              <button
                type="button"
                className="text-sm text-clay"
                onClick={() =>
                  replace({
                    name: food.name,
                    unit,
                    weight: food.weight,
                    quantityText: food.quantityText,
                    isPer100: false,
                  })
                }
              >
                {t('recipe.clear')}
              </button>
            </div>
          )}
          <label>
            {t('editor.basis')}
            <select
              disabled={!!isMismatched}
              value={food.isPer100 ? basis : 'amount'}
              onChange={event => handleBasis(event.target.value)}
            >
              <option value="amount">{t('editor.amount')}</option>
              {(!metric || basis === 'g') && <option value="g">{t('editor.hundred')}</option>}
              {(!metric || basis === 'ml') && <option value="ml">{t('recipe.perMl')}</option>}
            </select>
          </label>
          {food.isPer100 && !metric && (
            <label className="wrap-anywhere">
              {t('recipe.conversion', { unit, basis })}
              <input
                required
                inputMode="decimal"
                value={raw.conversion ?? format(food.conversion)}
                onChange={event => handleValue('conversion', event.target.value)}
              />
            </label>
          )}
          {food.calories !== undefined && (
            <p className="mt-0">
              {t(food.isEstimated ? 'recipe.estimated' : 'recipe.personal')}
              {food.hasEstimates && ' · ' + t('recipe.mixed')}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {NUTRIENTS.map(key => (
              <label key={key} className="grid min-w-0 content-end">
                {key === 'calories' ? t('log.calories') : t('day.' + key) + ' (g)'}
                <input
                  required
                  inputMode={key === 'calories' ? 'numeric' : 'decimal'}
                  value={raw[key] ?? format(food[key])}
                  onChange={event => handleValue(key, event.target.value)}
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  )
}
