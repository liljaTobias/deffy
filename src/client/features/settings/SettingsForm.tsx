import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'
import { InstallApp } from '@/features/install/InstallApp'
import { NutritionFields } from '@/features/nutrition/NutritionFields'
import { readNutrition } from '@/features/nutrition/readNutrition'

import { Language } from './Language'

import type { Goals } from '../../../shared/model'
import type { FormEvent } from 'react'

type SettingsFormProps = {
  goals: Goals
  onGoalsChange: (goals: Goals) => void
  username: string
  onSignOut: () => void
  isDeleting: boolean
  onClose: () => void
}

export const SettingsForm = ({
  goals,
  onGoalsChange,
  username,
  onSignOut,
  isDeleting,
  onClose,
}: SettingsFormProps) => {
  const { t } = useTranslation()
  const [isPending, setPending] = useState(false)
  const [error, setError] = useState<'positive' | 'failed'>()

  const isBusy = isDeleting || isPending

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return
    const form = new FormData(event.currentTarget)
    const nutrition = readNutrition(form)
    if (Object.entries(nutrition).some(([key, n]) => form.get(key) && n === 0)) {
      setError('positive')
      return
    }
    const goals = {
      calories: nutrition.calories || null,
      protein: nutrition.protein || null,
      carbs: nutrition.carbs || null,
      fat: nutrition.fat || null,
    }
    setPending(true)
    setError(undefined)
    try {
      await api('/settings', 'PUT', { goals })
      onGoalsChange(goals)
      onClose()
    } catch {
      setError('failed')
    } finally {
      setPending(false)
    }
  }

  const handleLogout = async () => {
    if (isBusy) return
    setPending(true)
    setError(undefined)
    try {
      await api('/auth/logout', 'POST', {})
      onSignOut()
    } catch {
      setError('failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <Sheet title={t('settings.title')} isBusy={isBusy} onClose={onClose}>
      <div className="grid gap-5">
        <form onSubmit={handleSave} className="grid gap-3">
          <h3 className="font-semibold">{t('settings.goals')}</h3>
          <p className="-mt-1.5">{t('settings.hint')}</p>
          <NutritionFields values={goals} isOptional />
          {error === 'positive' && <p role="alert">{t('error.positive')}</p>}
          <button disabled={isBusy} className="save">
            {t('settings.save')}
          </button>
        </form>
        <Language shouldPersist />
        <InstallApp />
        <div className="flex items-center justify-between gap-3">
          <b className="wrap-anywhere">{username}</b>
          <button className="secondary shrink-0" disabled={isBusy} onClick={handleLogout}>
            {t('auth.logout')}
          </button>
        </div>
      </div>
      {error === 'failed' && <p role="alert">{t('error.failed')}</p>}
    </Sheet>
  )
}
