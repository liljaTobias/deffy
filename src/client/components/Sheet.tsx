import { clsx } from 'clsx'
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
  isFullWidthOnPhone?: boolean
  onBack?: () => void
  onClose: () => void
  children: ReactNode
}

export const Sheet = ({
  title,
  isBusy,
  isFullWidthOnPhone,
  onBack,
  onClose,
  children,
}: SheetProps) => {
  const { t } = useTranslation()
  return (
    <dialog
      className={clsx(
        'm-auto w-[min(440px,100%)] rounded-[20px] bg-paper p-6 text-inherit backdrop:bg-[#27261d55] phone:mb-0 phone:rounded-b-none [&>div]:mb-5',
        isFullWidthOnPhone && 'phone:w-full phone:max-w-none',
      )}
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
