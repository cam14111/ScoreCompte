import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { router } from './app/router'
import { AlertProvider } from './contexts/AlertContext'
import { settingsStore } from './state/settingsStore'
import { registerSW } from './pwa/registerSW'
import { initializePredefinedModels } from './data/initialization'
import { backupManager } from './services/backup/BackupManager'
import { backupRepository } from './services/backup/BackupRepository'
import { googleAuthService } from './services/backup/GoogleAuthService'
import { isBackgroundCallback } from './services/backup/googleOAuth'
import { googleDriveService } from './services/backup/GoogleDriveService'
import { initVersionUpdateHandler } from './lib/versionUpdateHandler'
import './index.css'
import './theme.css'
import './score.css'

function initializeBackup() {
  let previous = googleAuthService.getAuthState()
  googleAuthService.addAuthStateListener((state) => {
    if (state.isAuthenticated && !previous.isAuthenticated) {
      // La première connexion active la sauvegarde. Une reprise conserve le choix de l'utilisateur.
      if (!previous.hasGrantedConsent) backupRepository.updateConfig({ enabled: true })
      backupManager.start()
    } else if (!state.isAuthenticated && previous.isAuthenticated) {
      backupManager.stop()
      googleDriveService.clearCache()
    }
    previous = state
  })

  googleAuthService.initialize()
  if (googleAuthService.isAuthenticated()) backupManager.start()
}

// L'iframe de renouvellement reçoit uniquement le résultat OAuth.
// Ne pas y lancer une deuxième instance de l'application.
if (!isBackgroundCallback()) {
  initVersionUpdateHandler()
  initializeBackup()
  settingsStore.init()
  initializePredefinedModels()
  registerSW()

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <AlertProvider>
        <RouterProvider router={router} />
      </AlertProvider>
    </React.StrictMode>,
  )
}
