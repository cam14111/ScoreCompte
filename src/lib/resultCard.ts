import { type Board, roundsLabel, winnerNames } from '@/data/board'

// La carte est produite localement, sans les photos ni les identifiants de profil.
export async function resultCard(b: Board) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 600 + Math.min(10, b.ranking.length) * 96
  const c = canvas.getContext('2d')!
  await document.fonts.ready
  const colors = getComputedStyle(document.documentElement)
  const color = (key: string) => 'hsl(' + colors.getPropertyValue('--' + key) + ')'
  c.fillStyle = color('background')
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = color('primary')
  c.fillRect(0, 0, 1080, 24)
  const line = (text: string, y: number, size: number, key = 'foreground', x = 72, width = 936) => {
    c.fillStyle = color(key)
    c.font = '800 ' + size + 'px Nunito, sans-serif'
    c.fillText(text, x, y, width)
  }
  line('ScoreCompte', 112, 46, 'muted-foreground')
  line(b.game.gameName, 235, 88)
  line((b.winners.length > 1 ? 'Ex æquo · ' : 'Victoire de ') + winnerNames(b), 328, 58)
  line(
    roundsLabel(b.complete.length) + ' · ' + new Date(b.game.startedAt).toLocaleDateString('fr-FR'),
    402,
    38,
    'muted-foreground',
  )
  b.ranking.slice(0, 10).forEach((r, i) => {
    const y = 520 + i * 96
    line(String(r.rank), y, 46, 'muted-foreground')
    line(r.player.name, y, 52, 'foreground', 165, 545)
    c.textAlign = 'right'
    line(r.score + ' pts', y, 52, 'foreground', 1008, 275)
    c.textAlign = 'left'
  })
  line(
    b.players.length > 10 ? 'Les 10 premiers sur ' + b.players.length : 'On prend la revanche ?',
    canvas.height - 62,
    36,
    'muted-foreground',
  )
  const blob = await new Promise<Blob>((ok, fail) =>
    canvas.toBlob((v) => (v ? ok(v) : fail(Error('Image indisponible')))),
  )
  return new File([blob], 'ScoreCompte.png', { type: 'image/png' })
}

export async function shareResult(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
