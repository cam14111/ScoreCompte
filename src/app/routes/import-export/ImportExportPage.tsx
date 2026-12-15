import { DataTabs } from '@/components/ui/DataTabs'
import { markDataDirty } from '@/data/repositories/backupIntegration'
import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Label } from '@/components/ui/Label'
import { Switch } from '@/components/ui/Switch'
import { Download, Upload, FileJson, FileSpreadsheet, AlertCircle, CheckCircle } from 'lucide-react'
import {
  exportToJSON,
  downloadJSON,
  exportToCSV,
  downloadCSV,
  importFromJSON,
  ExportData,
} from '@/lib/exportImport'
import { useAlertDialog } from '@/contexts/AlertContext'

export function ImportExportPage() {
  const { showAlert } = useAlertDialog()
  const [includeInProgress, setIncludeInProgress] = useState(true)
  const [includeFinished, setIncludeFinished] = useState(true)
  const [includePlayers, setIncludePlayers] = useState(true)
  const [includeModels, setIncludeModels] = useState(true)
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  const handleExportJSON = async () => {
    setIsExporting(true)
    try {
      const data = await exportToJSON({
        includeInProgress,
        includeFinished,
        includePlayers,
        includeModels,
      })
      downloadJSON(data)
    } catch (error) {
      console.error('Export error:', error)
      showAlert({
        title: "Erreur d'export",
        message: "Une erreur est survenue lors de l'export des données.",
        type: 'error',
      })
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportCSV = async () => {
    setIsExporting(true)
    try {
      const csv = await exportToCSV()
      downloadCSV(csv)
    } catch (error) {
      console.error('Ouvrir mes résultats dans Excel error:', error)
      showAlert({
        title: "Erreur d'export CSV",
        message: "Une erreur est survenue lors de l'export au format CSV.",
        type: 'error',
      })
    } finally {
      setIsExporting(false)
    }
  }

  const handleImportJSON = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setIsImporting(true)
    setImportMessage(null)

    try {
      const text = await file.text()
      const data: ExportData = JSON.parse(text)

      event.target.value = ''
      const effect =
        importMode === 'replace'
          ? 'Toutes les données de cet appareil seront remplacées, y compris les éléments absents du fichier.'
          : 'Seuls les éléments dont les identifiants sont nouveaux seront ajoutés.'
      if (
        !confirm(
          effect +
            '\n' +
            (data.players?.length ?? 0) +
            ' joueurs et ' +
            (data.games?.length ?? 0) +
            ' parties dans le fichier. Continuer ?',
        )
      )
        return
      const result = await importFromJSON(data, importMode)

      setImportMessage({
        type: result.success ? 'success' : 'error',
        text: result.message,
      })

      if (result.success) {
        markDataDirty()
        event.target.value = ''
      }
    } catch (error) {
      console.error('Import error:', error)
      setImportMessage({
        type: 'error',
        text: `Erreur lors de l'import : ${error instanceof Error ? error.message : 'Fichier invalide'}`,
      })
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <div className="container mx-auto p-4 max-w-2xl space-y-6">
      <DataTabs />
      {/* Sauvegarder mes données */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileJson className="h-5 w-5" />
            Sauvegarder mes données
          </CardTitle>
          <CardDescription>Choisis les données à inclure dans ton fichier JSON.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <Label>Parties en cours</Label>
              <Switch
                aria-label="Parties en cours"
                checked={includeInProgress}
                onCheckedChange={setIncludeInProgress}
              />
            </div>
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <Label>Parties terminées</Label>
              <Switch
                aria-label="Parties terminées"
                checked={includeFinished}
                onCheckedChange={setIncludeFinished}
              />
            </div>
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <Label>Joueurs</Label>
              <Switch
                aria-label="Joueurs"
                checked={includePlayers}
                onCheckedChange={setIncludePlayers}
              />
            </div>
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <Label>Modèles de jeux</Label>
              <Switch
                aria-label="Modèles de jeux"
                checked={includeModels}
                onCheckedChange={setIncludeModels}
              />
            </div>
          </div>

          <Button
            onClick={handleExportJSON}
            disabled={
              isExporting ||
              (!includeInProgress && !includeFinished && !includePlayers && !includeModels)
            }
            className="w-full"
          >
            <Download className="h-4 w-4 mr-2" />
            {isExporting ? 'Export en cours...' : 'Exporter en JSON'}
          </Button>
        </CardContent>
      </Card>

      {/* Ouvrir mes résultats dans Excel */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Ouvrir mes résultats dans Excel
          </CardTitle>
          <CardDescription>
            Exporte les résultats des parties terminées avec au moins une manche complète.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={handleExportCSV} disabled={isExporting} className="w-full" variant="outline">
            <Download className="h-4 w-4 mr-2" />
            {isExporting ? 'Export en cours...' : 'Exporter en CSV'}
          </Button>
        </CardContent>
      </Card>

      {/* Restaurer un fichier */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Restaurer un fichier
          </CardTitle>
          <CardDescription>Importe une sauvegarde JSON de ScoreCompte.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="border rounded-lg p-4 space-y-3">
              <Label>Mode d'import</Label>
              <button
                className={`w-full p-3 border rounded-lg text-left transition-colors touch-manipulation ${
                  importMode === 'merge' ? 'bg-primary/10 border-primary' : 'hover:bg-accent'
                }`}
                onClick={() => setImportMode('merge')}
              >
                <div className="font-medium">Fusion</div>
                <div className="text-sm text-muted-foreground">
                  Ajoute les nouvelles données sans supprimer l'existant
                </div>
              </button>
              <button
                className={`w-full p-3 border rounded-lg text-left transition-colors touch-manipulation ${
                  importMode === 'replace' ? 'bg-primary/10 border-primary' : 'hover:bg-accent'
                }`}
                onClick={() => setImportMode('replace')}
              >
                <div className="font-medium text-destructive">Remplacement</div>
                <div className="text-sm text-muted-foreground">
                  ⚠️ Supprime toutes les données existantes avant l'import
                </div>
              </button>
            </div>
          </div>

          {importMessage && (
            <div
              className={`p-4 rounded-lg border flex items-start gap-3 ${
                importMessage.type === 'success'
                  ? 'bg-green-500/10 border-green-500/50 text-green-500'
                  : 'bg-red-500/10 border-red-500/50 text-red-500'
              }`}
            >
              {importMessage.type === 'success' ? (
                <CheckCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              )}
              <p className="text-sm">{importMessage.text}</p>
            </div>
          )}

          <div className="relative">
            <input
              type="file"
              accept=".json"
              onChange={handleImportJSON}
              disabled={isImporting}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              id="import-file"
            />
            <Button
              disabled={isImporting}
              className="w-full pointer-events-none"
              variant={importMode === 'replace' ? 'destructive' : 'default'}
            >
              <Upload className="h-4 w-4 mr-2" />
              {isImporting ? 'Import en cours...' : 'Sélectionner un fichier JSON'}
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            Format accepté : fichier JSON exporté depuis cette application
          </p>
        </CardContent>
      </Card>

      <p className="muted">
        Garde une copie JSON complète avant un remplacement. Le CSV sert à consulter les résultats dans
        un tableur.
      </p>
    </div>
  )
}
