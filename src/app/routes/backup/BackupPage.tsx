import { DataTabs } from '@/components/ui/DataTabs'
import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Label } from '@/components/ui/Label'
import { Switch } from '@/components/ui/Switch'
import {
  Cloud,
  CloudOff,
  Upload,
  Download,
  Trash2,
  CheckCircle,
  AlertCircle,
  Loader2,
  HardDrive,
  RefreshCw,
} from 'lucide-react'
import {
  useGoogleAuth,
  useBackupStatus,
  useCreateBackup,
  useListBackups,
  useRestoreBackup,
} from '@/hooks/useBackup'
import { formatFileSize, formatRelativeTime } from '@/services/backup/utils'
import { askConfirmation, showAlert } from '@/lib/messages'

export function BackupPage() {
  const { isAuthenticated, authState, isLoading: authLoading, signIn, signOut } = useGoogleAuth()

  const { config, lastBackup, isDirty, isOnline, queuedBackups, updateConfig } = useBackupStatus()

  const { createBackup, isCreating } = useCreateBackup()
  const {
    backups,
    isLoading: backupsLoading,
    loadBackups,
    deleteBackup,
  } = useListBackups(isAuthenticated && isOnline)
  const { restoreBackup, isRestoring } = useRestoreBackup()

  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('replace')

  const handleSignIn = () => {
    try {
      signIn()
    } catch (error) {
      showAlert({
        title: 'Erreur de connexion',
        message: error instanceof Error ? error.message : 'Erreur inconnue',
        type: 'error',
      })
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
      showAlert({
        title: 'Déconnexion réussie',
        message: 'Ton compte Google Drive est déconnecté.',
        type: 'success',
      })
    } catch (error) {
      showAlert({
        title: 'Erreur de déconnexion',
        message: error instanceof Error ? error.message : 'Erreur inconnue',
        type: 'error',
      })
    }
  }

  const handleCreateBackup = async () => {
    try {
      const result = await createBackup()
      if (!result.success) throw Error(result.error || 'Échec de la sauvegarde.')
      if (!result.fileId) {
        showAlert({
          title: 'Sauvegarde en attente',
          message: 'La copie est gardée sur cet appareil en attendant son envoi sur Drive.',
          type: 'info',
        })
        return
      }
      showAlert({
        title: 'Sauvegarde réussie',
        message: result.fileName || 'Copie enregistrée sur Drive.',
        type: 'success',
      })
      await loadBackups()
    } catch (error) {
      showAlert({
        title: 'Erreur de sauvegarde',
        message: error instanceof Error ? error.message : 'Erreur inconnue',
        type: 'error',
      })
    }
  }

  const handleRestore = async (fileId: string, fileName: string) => {
    try {
      const replace = restoreMode === 'replace'
      const confirmed = await askConfirmation({
        type: replace ? 'warning' : 'restore',
        title: replace ? 'Remplacer tes données ?' : 'Fusionner les données ?',
        message: (
          <>
            <p>
              <strong>{fileName}</strong>
            </p>
            <p>
              {replace
                ? 'Cette sauvegarde remplacera toutes les données de cet appareil.'
                : 'Les nouvelles données seront ajoutées. Les éléments déjà présents dans la sauvegarde et sur cet appareil seront mis à jour avec la version de Drive.'}
            </p>
            <p>Une copie de sécurité sera créée sur Drive avant la restauration.</p>
          </>
        ),
        confirmText: replace ? 'Remplacer' : 'Fusionner',
        destructive: replace,
      })

      if (!confirmed) return

      const result = await restoreBackup(fileId, {
        mode: restoreMode,
        validateSchema: true,
        createBackupBeforeRestore: true,
      })

      if (result.success) {
        showAlert({
          title: 'Restauration réussie',
          message: `Sauvegarde restaurée avec succès.\n${
            result.recordsImported
              ? `${result.recordsImported.games} parties, ${result.recordsImported.players} joueurs importés.`
              : ''
          }`,
          type: 'success',
        })
      } else {
        throw new Error(result.error || 'Erreur inconnue')
      }
    } catch (error) {
      showAlert({
        title: 'Erreur de restauration',
        message: error instanceof Error ? error.message : 'Erreur inconnue',
        type: 'error',
      })
    }
  }

  const handleDelete = async (fileId: string, fileName: string) => {
    try {
      const confirmed = await askConfirmation({
        type: 'delete',
        title: 'Supprimer la sauvegarde ?',
        message: (
          <>
            La copie <strong>{fileName}</strong> sera supprimée de Google Drive. Les données de cet
            appareil seront conservées.
          </>
        ),
        confirmText: 'Supprimer',
        destructive: true,
      })

      if (!confirmed) return

      await deleteBackup(fileId)
      showAlert({
        title: 'Suppression réussie',
        message: 'La copie a été supprimée de Google Drive.',
        type: 'success',
      })
    } catch (error) {
      showAlert({
        title: 'Erreur de suppression',
        message: error instanceof Error ? error.message : 'Erreur inconnue',
        type: 'error',
      })
    }
  }

  const lastSuccess = [
    lastBackup.status === 'success' ? lastBackup.timestamp : null,
    ...backups.map((b) => b.createdTime),
  ]
    .filter((d): d is string => !!d)
    .sort()
    .pop()
  return (
    <div className="container mx-auto p-4 max-w-2xl space-y-6">
      <DataTabs />
      {isAuthenticated && (
        <div className="panel">
          <strong>Dernière copie réussie sur Drive</strong>
          <p>
            {lastSuccess
              ? new Date(lastSuccess).toLocaleString('fr-FR')
              : backupsLoading
                ? 'Vérification…'
                : 'Aucune copie confirmée'}
          </p>
        </div>
      )}
      {/* Statut connexion réseau */}
      {!isOnline && (
        <Card className="border-orange-500/50 bg-orange-500/10">
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <CloudOff className="h-5 w-5 text-orange-500" />
              <p className="text-sm">Hors ligne · Les sauvegardes attendront la reconnexion.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Queue des backups */}
      {queuedBackups.length > 0 && (
        <Card className="border-blue-500/50 bg-blue-500/10">
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <HardDrive className="h-5 w-5 text-blue-500" />
              <p className="text-sm">{queuedBackups.length} sauvegarde(s) en attente</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Connexion Google */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cloud className="h-5 w-5" />
            Connexion Google Drive
          </CardTitle>
          <CardDescription>
            {authState.userEmail ||
              (authState.hasGrantedConsent
                ? 'Compte Google Drive'
                : 'Connectez-vous avec votre compte Google pour activer la sauvegarde')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {authState.isRestoring ? (
            <p className="flex items-center gap-2 text-sm" role="status">
              <Loader2 className="h-4 w-4 animate-spin" />
              Connexion à Google Drive…
            </p>
          ) : !isAuthenticated ? (
            <>
              <div className="p-4 border rounded-lg bg-muted/30">
                <p className="text-sm text-muted-foreground">
                  {authState.error ||
                    (!authState.hasGrantedConsent
                      ? 'Vos sauvegardes seront stockées dans le dossier « Score_Compte » de votre Google Drive.'
                      : authState.userEmail
                        ? 'Votre compte est mémorisé. Les sauvegardes reprendront une fois la connexion rétablie.'
                        : 'Confirmez une fois le compte utilisé pour vos sauvegardes. L’application mémorisera son adresse.')}
                </p>
              </div>
              <Button onClick={handleSignIn} disabled={authLoading || !isOnline} className="w-full">
                {authLoading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Cloud className="h-4 w-4 mr-2" />
                )}
                {authState.hasGrantedConsent ? 'Reprendre la connexion' : 'Se connecter à Google'}
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-3 p-4 border rounded-lg bg-green-500/10 border-green-500/50">
              <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0" />
              <p className="text-sm font-medium">Connecté</p>
            </div>
          )}
          {(isAuthenticated || authState.hasGrantedConsent) && (
            <Button onClick={handleSignOut} disabled={authLoading} variant="outline" className="w-full">
              Se déconnecter
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Configuration sauvegarde automatique */}
      {isAuthenticated && (
        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
            <CardDescription>Paramètres de la sauvegarde automatique</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div>
                <Label>Sauvegarde automatique</Label>
                <p className="text-xs text-muted-foreground">
                  Sauvegarder automatiquement les changements
                </p>
              </div>
              <Switch
                aria-label="Sauvegarde automatique"
                checked={config.enabled}
                onCheckedChange={(enabled) => updateConfig({ enabled })}
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div>
                <Label>Sauvegarde à la fermeture</Label>
                <p className="text-xs text-muted-foreground">
                  Créer une sauvegarde lors de la fermeture de l'app
                </p>
              </div>
              <Switch
                aria-label="Sauvegarde à la fermeture"
                checked={config.backupOnAppClose}
                onCheckedChange={(backupOnAppClose) => updateConfig({ backupOnAppClose })}
              />
            </div>

            <div className="p-3 border rounded-lg space-y-2">
              <Label>Intervalle de sauvegarde</Label>
              <p className="text-xs text-muted-foreground">Fréquence des sauvegardes automatiques</p>
              <select
                value={config.autoBackupInterval}
                onChange={(e) => updateConfig({ autoBackupInterval: Number(e.target.value) })}
                className="w-full p-2 border rounded bg-background text-foreground"
              >
                <option value={15}>Toutes les 15 minutes</option>
                <option value={30}>Toutes les 30 minutes</option>
                <option value={60}>Toutes les heures</option>
                <option value={120}>Toutes les 2 heures</option>
              </select>
            </div>

            <div className="p-3 border rounded-lg space-y-2">
              <Label>Nombre de sauvegardes à conserver</Label>
              <p className="text-xs text-muted-foreground">
                Les sauvegardes les plus anciennes seront supprimées
              </p>
              <select
                value={config.maxBackupsToKeep}
                onChange={(e) => updateConfig({ maxBackupsToKeep: Number(e.target.value) })}
                className="w-full p-2 border rounded bg-background text-foreground"
              >
                <option value={3}>3 sauvegardes</option>
                <option value={5}>5 sauvegardes</option>
                <option value={10}>10 sauvegardes</option>
                <option value={20}>20 sauvegardes</option>
              </select>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Statut du dernier backup */}
      {isAuthenticated && lastBackup.timestamp && (
        <Card>
          <CardHeader>
            <CardTitle>Dernière tentative</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Statut</span>
                <div className="flex items-center gap-2">
                  {lastBackup.status === 'success' && <CheckCircle className="h-4 w-4 text-green-500" />}
                  {lastBackup.status === 'error' && <AlertCircle className="h-4 w-4 text-red-500" />}
                  <span className="text-sm font-medium">
                    {lastBackup.status === 'success' && 'Réussi'}
                    {lastBackup.status === 'error' && 'Échec'}
                    {lastBackup.status === 'uploading' && 'En cours...'}
                    {lastBackup.status === 'offline_queued' && 'En attente'}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Date</span>
                <span className="text-sm">{formatRelativeTime(lastBackup.timestamp)}</span>
              </div>
              {lastBackup.fileName && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Fichier</span>
                  <span className="text-xs font-mono truncate max-w-[200px]">{lastBackup.fileName}</span>
                </div>
              )}
              {lastBackup.error && (
                <div className="p-2 rounded bg-red-500/10 border border-red-500/50">
                  <p className="text-xs text-red-500">{lastBackup.error}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sauvegarde manuelle */}
      {isAuthenticated && (
        <Card>
          <CardHeader>
            <CardTitle>Sauvegarde manuelle</CardTitle>
            <CardDescription>Créer une sauvegarde immédiatement</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isDirty && (
              <div className="p-3 bg-orange-500/10 border border-orange-500/50 rounded-lg">
                <p className="text-sm text-orange-500">⚠️ Vous avez des changements non sauvegardés</p>
              </div>
            )}
            <Button onClick={handleCreateBackup} disabled={isCreating || !isOnline} className="w-full">
              {isCreating ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              {isCreating ? 'Sauvegarde en cours...' : 'Sauvegarder maintenant'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Liste des backups */}
      {isAuthenticated && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Mes sauvegardes</CardTitle>
                <CardDescription>Liste des sauvegardes sur Google Drive</CardDescription>
              </div>
              <Button onClick={loadBackups} disabled={backupsLoading} variant="outline" size="sm">
                <RefreshCw className={`h-4 w-4 ${backupsLoading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Mode de restauration */}
            <div className="border rounded-lg p-3 space-y-2">
              <Label>Mode de restauration</Label>
              <div className="space-y-2">
                <button
                  className={`w-full p-2 border rounded text-left text-sm transition-colors ${
                    restoreMode === 'replace' ? 'bg-primary/10 border-primary' : 'hover:bg-accent'
                  }`}
                  onClick={() => setRestoreMode('replace')}
                >
                  <div className="font-medium text-destructive">Remplacement</div>
                  <div className="text-xs text-muted-foreground">
                    Efface toutes les données actuelles
                  </div>
                </button>
                <button
                  className={`w-full p-2 border rounded text-left text-sm transition-colors ${
                    restoreMode === 'merge' ? 'bg-primary/10 border-primary' : 'hover:bg-accent'
                  }`}
                  onClick={() => setRestoreMode('merge')}
                >
                  <div className="font-medium">Fusion</div>
                  <div className="text-xs text-muted-foreground">
                    Ajoute les données et met à jour les éléments de même identifiant
                  </div>
                </button>
              </div>
            </div>

            {backupsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : backups.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p className="text-sm">Aucune sauvegarde trouvée</p>
              </div>
            ) : (
              <div className="space-y-2">
                {backups.map((backup) => (
                  <div key={backup.id} className="border rounded-lg p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{backup.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatRelativeTime(backup.createdTime)} • {formatFileSize(backup.size)}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleRestore(backup.id, backup.name)}
                        disabled={isRestoring || !isOnline}
                        size="sm"
                        variant="outline"
                        className="flex-1"
                      >
                        <Download className="h-3 w-3 mr-1" />
                        Restaurer
                      </Button>
                      <Button
                        aria-label={'Supprimer ' + backup.name}
                        onClick={() => handleDelete(backup.id, backup.name)}
                        disabled={isRestoring}
                        size="sm"
                        variant="outline"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <details className="fold">
        <summary>Comment ça marche ?</summary>
        <p>
          Les copies compressées se trouvent dans le dossier Score_Compte de ton Drive. Après une
          coupure, les sauvegardes en attente sont envoyées à la reconnexion. Pour changer d’appareil,
          connecte-toi au même compte et choisis une copie à restaurer.
        </p>
      </details>
    </div>
  )
}
