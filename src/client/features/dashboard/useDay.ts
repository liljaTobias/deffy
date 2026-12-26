import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'

import type { Meal } from '../../../shared/model'

type MealChange = Meal | { deletedId: number }

export const updateMeals = (meals: Meal[], saved: MealChange) => {
  if ('deletedId' in saved) return meals.filter(meal => meal.id !== saved.deletedId)
  const next = [...meals.filter(meal => meal.id !== saved.id), saved]
  return next.sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id)
}

const getToday = () => new Date().setHours(0, 0, 0, 0)

const subscribeToFocus = (onFocus: () => void) => {
  window.addEventListener('focus', onFocus)
  return () => window.removeEventListener('focus', onFocus)
}

export const useDay = () => {
  const { i18n } = useTranslation()
  const today = useSyncExternalStore(subscribeToFocus, getToday)
  const [offset, setOffset] = useState(0)
  const [day, setDay] = useState<{ date: string; meals: Meal[] | 'failed' }>()
  const loadedDate = day?.date
  const [isDeleting, setDeleting] = useState(false)

  const selected = new Date(today)
  const currentYear = selected.getFullYear()
  selected.setDate(selected.getDate() + offset)
  const date = selected.toLocaleDateString('sv-SE')
  const isNavigating = day !== undefined && day.meals !== 'failed' && day.date !== date
  const displayed = isNavigating ? new Date(day.date + 'T00:00:00') : selected
  const formatted = displayed.toLocaleDateString(i18n.language, {
    day: 'numeric',
    month: 'long',
    year: displayed.getFullYear() !== currentYear ? 'numeric' : undefined,
  })

  useEffect(() => {
    if (loadedDate === date) return
    let isActive = true
    const loadMeals = async () => {
      try {
        const meals = await api<Meal[]>('/meals?date=' + date)
        if (isActive) {
          setDay({ date, meals })
        }
      } catch {
        if (isActive) {
          setDay({ date, meals: 'failed' })
        }
      }
    }
    void loadMeals()
    return () => {
      isActive = false
    }
  }, [date, loadedDate])

  const update = (change: MealChange) => {
    setDay(current =>
      current?.date === date && current.meals !== 'failed'
        ? { date, meals: updateMeals(current.meals, change) }
        : current,
    )
  }

  const remove = async (id: number) => {
    setDeleting(true)
    try {
      await api('/meals/' + id, 'DELETE', {})
      update({ deletedId: id })
    } finally {
      setDeleting(false)
    }
  }

  const result = loadedDate === date || isNavigating ? day?.meals : undefined
  return {
    date,
    formatted,
    offset,
    isToday: displayed.getTime() === today,
    isNavigating,
    navigate: setOffset,
    meals: result === 'failed' ? undefined : result,
    hasFailed: result === 'failed',
    handleRetry: () => setDay(undefined),
    update,
    remove,
    isDeleting,
  }
}
