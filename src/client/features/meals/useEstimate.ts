import { useState } from 'react'

import { api } from '@/api'

import type { Food, Meal } from '../../../shared/model'

const ESTIMATE_ERRORS = ['noSecret', 'missingKey', 'invalidKey', 'timeout', 'limited'] as const

export const useEstimate = (editing?: Meal) => {
  const [foods, setFoods] = useState<Food[] | undefined>(editing?.items)
  const [title, setTitle] = useState(editing?.name ?? '')
  const [isEstimating, setEstimating] = useState(false)
  const [estimateError, setEstimateError] = useState<
    (typeof ESTIMATE_ERRORS)[number] | 'estimateFailed'
  >()
  const estimate = async (draft: string) => {
    setEstimating(true)
    setEstimateError(undefined)
    try {
      const result = await api<{ name: string; items: Food[] }>('/meals/estimate', 'POST', {
        description: draft,
      })
      setFoods(result.items)
      setTitle(result.name)
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      setEstimateError(ESTIMATE_ERRORS.find(message => message === code) ?? 'estimateFailed')
    } finally {
      setEstimating(false)
    }
  }

  return { foods, setFoods, title, setTitle, isEstimating, estimateError, estimate }
}
