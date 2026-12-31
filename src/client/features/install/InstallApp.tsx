import { useContext } from 'react'
import { useTranslation } from 'react-i18next'

import { Sheet } from '@/components/Sheet'

import { InstallAppContext } from './InstallAppProvider'

export const InstallApp = () => {
  const { t } = useTranslation()
  const installApp = useContext(InstallAppContext)

  if (!installApp?.mode) return null

  const isIOS = installApp.mode === 'ios'

  return (
    <>
      <button
        className="secondary w-full"
        onClick={isIOS ? installApp.handleOpenInstructions : installApp.handleInstall}
      >
        {t('install.add')}
      </button>
      {isIOS && installApp.isInstructionsOpen && (
        <Sheet
          title={t('install.title')}
          isBusy={false}
          onClose={installApp.handleCloseInstructions}
        >
          <p>{t(installApp.isIOSBrowser ? 'install.iosSafariHelp' : 'install.iosBrowserHelp')}</p>
        </Sheet>
      )}
    </>
  )
}
