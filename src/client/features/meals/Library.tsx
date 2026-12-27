import { Bookmark, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api } from '@/api'
import { Sheet } from '@/components/Sheet'

import { portion } from '../../../shared/library'
import { LibraryEditor } from './LibraryEditor'
import { LogPortion, defaultPortion } from './LogPortion'
import { RecipeEditor } from './RecipeEditor'

import type { LibraryItem, LibraryInput } from '../../../shared/library'
import type { Meal } from '../../../shared/model'
import type { ReactNode } from 'react'

type LibraryProps = {
  children?: ReactNode
  diary?: Meal
  date: string
  isDeleting: boolean
  onSave: (meal: Meal) => void
  onClose: () => void
}
type Page =
  | { mode: 'menu' | 'list' }
  | { mode: 'log'; item: LibraryItem }
  | { mode: 'editor'; initial?: LibraryInput; id?: number }

export const Library = ({ children, diary, date, isDeleting, onSave, onClose }: LibraryProps) => {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState<Page>(
    diary
      ? {
          mode: 'editor',
          initial: {
            kind: 'meal',
            name: diary.name,
            isPer100: false,
            calories: diary.calories,
            protein: diary.protein,
            carbs: diary.carbs,
            fat: diary.fat,
          },
        }
      : { mode: 'menu' },
  )
  const [items, setItems] = useState<LibraryItem[] | 'failed'>()
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [isPending, setPending] = useState(false)
  const isBusy = isPending || isDeleting
  const handleShowList = () => setPage({ mode: 'list' })
  useEffect(() => {
    if (diary) return
    let isActive = true
    const load = async () => {
      try {
        const result = await api<LibraryItem[]>('/library')
        if (isActive) {
          setItems(result)
        }
      } catch {
        if (isActive) {
          setItems('failed')
        }
      }
    }
    void load()
    return () => {
      isActive = false
    }
  }, [diary, attempt])
  const handleReload = () => {
    setItems(undefined)
    setAttempt(n => n + 1)
  }

  if (page.mode === 'editor') {
    const title = page.id ? 'log.edit' : 'library.' + (page.initial?.kind ?? 'meal')
    const handleChange = async (input?: LibraryInput) => {
      setPending(true)
      try {
        if (page.id) {
          await api('/library/' + page.id, input ? 'PUT' : 'DELETE', input ?? {})
        } else {
          await api('/library', 'POST', input)
        }
        if (diary) return onClose()
        handleReload()
        setQuery('')
        handleShowList()
      } finally {
        setPending(false)
      }
    }
    if (page.initial?.kind === 'recipe') {
      return (
        <RecipeEditor
          initial={page.initial}
          id={page.id}
          date={date}
          isBusy={isBusy}
          onBack={handleShowList}
          onClose={onClose}
          onSave={handleChange}
          onLog={onSave}
          onRemove={() => handleChange()}
        />
      )
    }
    return (
      <Sheet
        key="editor"
        title={t(diary ? 'editor.save' : title)}
        isBusy={isBusy}
        onClose={onClose}
        onBack={diary ? undefined : handleShowList}
      >
        <LibraryEditor
          initial={page.initial}
          isEditing={!!page.id}
          isBusy={isBusy}
          onSave={handleChange}
          onRemove={() => handleChange()}
        />
      </Sheet>
    )
  }
  if (page.mode === 'log') {
    const { item } = page
    return (
      <LogPortion
        item={item}
        date={date}
        isDeleting={isDeleting}
        onClose={onClose}
        onSave={onSave}
        onBack={handleShowList}
        onEdit={() => setPage({ mode: 'editor', initial: item.input, id: item.id })}
      />
    )
  }
  const isMenu = page.mode === 'menu'
  const all = Array.isArray(items) ? items : []
  const visible = isMenu
    ? all.filter(item => item.uses > 0).slice(0, 3)
    : all.filter(item => item.input.name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Sheet
      key={page.mode}
      title={t(isMenu ? 'log.add' : 'library.title')}
      isBusy={isBusy}
      onClose={onClose}
      onBack={isMenu ? undefined : () => setPage({ mode: 'menu' })}
    >
      {isMenu ? (
        <>
          {children}
          <button
            className="flex min-h-15 w-full gap-3 rounded-none border-y border-line font-semibold"
            onClick={handleShowList}
          >
            <Bookmark className="text-clay" />
            {t('library.title')}
            <ChevronRight className="ml-auto" size={18} />
          </button>
          {visible.length > 0 && (
            <h3 className="mt-4 font-semibold text-clay">{t('library.frequent')}</h3>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button className="secondary" onClick={() => setPage({ mode: 'editor' })}>
              {t('library.meal')}
            </button>
            <button
              className="secondary"
              onClick={() =>
                setPage({ mode: 'editor', initial: { name: '', kind: 'recipe', ingredients: [] } })
              }
            >
              {t('library.recipe')}
            </button>
          </div>
          <input
            type="search"
            className="mb-3"
            aria-label={t('library.search')}
            placeholder={t('library.search')}
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
          {!items && <p role="status">{t('log.loading')}</p>}
          {items === 'failed' && (
            <div role="alert">
              {t('error.failed')}
              <button className="secondary" onClick={handleReload}>
                {t('log.retry')}
              </button>
            </div>
          )}
          {Array.isArray(items) && !visible.length && (
            <p role="status">{t(items.length ? 'library.none' : 'library.empty')}</p>
          )}
        </>
      )}
      <ul>
        {visible.map(item => {
          const { unit, amount } = defaultPortion(item)
          const basis =
            unit === 'whole'
              ? t(item.input.kind === 'recipe' ? 'editor.batch' : 'library.whole')
              : amount.toLocaleString(i18n.language) +
                ' ' +
                (unit === 'g' ? 'g' : t('library.portions', { count: amount }))
          const { calories } = portion(item.input, unit, amount)
          return (
            <li key={item.id}>
              <button
                className="w-full justify-items-start rounded-none border-b border-line py-3 text-left"
                onClick={() => setPage({ mode: 'log', item })}
              >
                <b className="wrap-anywhere">{item.input.name}</b>
                <span className="text-sm text-muted tabular-nums">
                  {basis} · {t('day.kcal', { value: calories.toLocaleString(i18n.language) })}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
