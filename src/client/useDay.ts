import { useEffect, useState } from 'react'
import type { Meal } from '../shared/model'
import { api } from './api'

export function updateMeals(meals: Meal[], saved: Meal | { deletedId: number }) {
  if ('deletedId' in saved) return meals.filter(meal => meal.id !== saved.deletedId)
  const next = [...meals.filter(meal => meal.id !== saved.id), saved]
  return next.sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id)
}

export function useDay(date: string) {
  const [day, setDay] = useState<{ date: string, meals: Meal[] | null }>()
  const [attempt, setAttempt] = useState(0)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let active = true
    setDay(undefined)
    api<Meal[]>('/meals?date=' + date).then(meals => {
      if (active) setDay({ date, meals })
    }).catch(() => {
      if (active) setDay({ date, meals: null })
    })
    return () => { active = false }
  }, [date, attempt])

  function update(change: Meal | { deletedId: number }) {
    setDay(current => current?.date === date && current.meals
      ? { date, meals: updateMeals(current.meals, change) }
      : current)
  }

  async function remove(id: number) {
    setDeleting(true)
    try {
      await api('/meals/' + id, 'DELETE', {})
      update({ deletedId: id })
    } finally { setDeleting(false) }
  }

  const meals = day?.date === date ? day.meals : undefined
  return { meals, failed: meals === null, retry: () => setAttempt(n => n + 1), update, remove, deleting }
}
