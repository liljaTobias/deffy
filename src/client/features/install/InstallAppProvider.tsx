import { createContext, useEffect, useState } from 'react'

import type { ReactNode } from 'react'

type InstallMode = 'browser' | 'ios'

type DeferredInstallPrompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

type InstallAppContextValue = {
  mode: InstallMode | undefined
  isIOSBrowser: boolean
  isInstructionsOpen: boolean
  handleInstall: () => Promise<void>
  handleOpenInstructions: () => void
  handleCloseInstructions: () => void
}

export const InstallAppContext = createContext<InstallAppContextValue | undefined>(undefined)

type InstallAppProviderProps = {
  children: ReactNode
}

const isIOSDevice = (userAgent: string, platform: string, maxTouchPoints: number) =>
  /iPad|iPhone|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)

const isSafari = (userAgent: string) =>
  /Safari/i.test(userAgent) &&
  !/CriOS|FxiOS|EdgiOS|EdgA|OPiOS|OPT\/|GSA|DuckDuckGo|Brave|Vivaldi|YaBrowser|Chrome|Chromium|Firefox|Aloha|Ddg/i.test(
    userAgent,
  )

const isStandaloneDisplay = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export const InstallAppProvider = ({ children }: InstallAppProviderProps) => {
  const [deferredPrompt, setDeferredPrompt] = useState<DeferredInstallPrompt>()
  const [isStandalone, setIsStandalone] = useState(isStandaloneDisplay)
  const [isInstructionsOpen, setInstructionsOpen] = useState(false)
  const isIOS = isIOSDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
  const isIOSBrowser = isIOS && isSafari(navigator.userAgent)

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(display-mode: standalone)')
    const updateStandalone = () => setIsStandalone(isStandaloneDisplay())
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as DeferredInstallPrompt)
    }
    const handleAppInstalled = () => {
      setDeferredPrompt(undefined)
      setIsStandalone(true)
    }

    updateStandalone()
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    mediaQuery?.addEventListener('change', updateStandalone)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
      mediaQuery?.removeEventListener('change', updateStandalone)
    }
  }, [])

  const handleInstall = async () => {
    if (!deferredPrompt) return
    try {
      await deferredPrompt.prompt()
      await deferredPrompt.userChoice
    } finally {
      setDeferredPrompt(undefined)
    }
  }

  const handleOpenInstructions = () => setInstructionsOpen(true)
  const handleCloseInstructions = () => setInstructionsOpen(false)
  let mode: InstallMode | undefined
  if (!isStandalone) {
    if (deferredPrompt) {
      mode = 'browser'
    } else if (isIOS) {
      mode = 'ios'
    }
  }

  return (
    <InstallAppContext.Provider
      value={{
        mode,
        isIOSBrowser,
        isInstructionsOpen,
        handleInstall,
        handleOpenInstructions,
        handleCloseInstructions,
      }}
    >
      {children}
    </InstallAppContext.Provider>
  )
}
