import { ChevronLeft, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ReactNode } from 'react'

const handleDialogRef = (dialog: HTMLDialogElement) => {
  dialog.showModal()
  return () => dialog.close()
}

type SheetProps = {
  title: string
  isBusy: boolean
  onBack?: () => void
  onClose: () => void
  children: ReactNode
}

export const Sheet = ({ title, isBusy, onBack, onClose, children }: SheetProps) => {
  const { t } = useTranslation()
  return (
    <dialog
      className="m-auto w-[min(440px,100%)] rounded-[20px] bg-paper p-6 text-inherit backdrop:bg-[#27261d55] phone:mb-0 phone:w-full phone:max-w-none phone:rounded-b-none phone:pb-[calc(1.5rem+env(safe-area-inset-bottom))] phone:after:pointer-events-none phone:after:fixed phone:after:inset-x-0 phone:after:bottom-0 phone:after:h-2 phone:after:bg-paper [&>div]:mb-5"
      ref={handleDialogRef}
      closedby={isBusy ? 'none' : 'closerequest'}
      aria-labelledby="sheet-title"
      onCancel={event => {
        if (isBusy) {
          event.preventDefault()
        } else {
          onClose()
        }
      }}
    >
      <div className="flex items-center justify-between">
        {onBack && (
          <button disabled={isBusy} aria-label={t('log.back')} onClick={onBack}>
            <ChevronLeft />
          </button>
        )}
        <h2 className="flex-1" id="sheet-title">
          {title}
        </h2>
        <button disabled={isBusy} aria-label={t('settings.close')} onClick={onClose}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
