import type { Template } from '@/components/game/Rules'

export function modelLink(m: Template) {
  const fields = [
    m.name,
    m.minPlayers,
    m.maxPlayers,
    m.scoringMode,
    m.scoreLimit,
    m.turnLimit,
    m.showTurns,
    m.showIntermediate,
  ]
  const bytes = new TextEncoder().encode(JSON.stringify(fields))
  return (
    new URL(import.meta.env.BASE_URL, location.origin).href +
    '#modele=' +
    btoa(String.fromCharCode(...bytes))
      .replace(/[+]/g, '-')
      .split('/')
      .join('_')
      .replace(/=/g, '')
  )
}

export function readModelLink(hash: string): Template | null {
  try {
    if (!/^#modele=[a-zA-Z0-9_-]{1,1400}$/.test(hash)) return null
    const raw = atob(hash.slice(8).replace(/-/g, '+').replace(/_/g, '/'))
    const data: unknown = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))),
    )
    if (!Array.isArray(data) || data.length !== 8) return null
    const [
      name,
      minPlayers,
      maxPlayers,
      scoringMode,
      scoreLimit,
      turnLimit,
      showTurns,
      showIntermediate,
    ] = data
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 80 ||
      !Number.isInteger(minPlayers) ||
      !Number.isInteger(maxPlayers) ||
      minPlayers < 2 ||
      maxPlayers > 100 ||
      maxPlayers < minPlayers ||
      !['NORMAL', 'INVERTED'].includes(scoringMode) ||
      typeof showTurns !== 'boolean' ||
      typeof showIntermediate !== 'boolean' ||
      [scoreLimit, turnLimit].some((v) => v !== null && (!Number.isInteger(v) || v < 1 || v > 9999999))
    )
      return null
    return {
      name: name.trim(),
      minPlayers,
      maxPlayers,
      scoringMode,
      scoreLimit: scoreLimit ?? undefined,
      turnLimit: turnLimit ?? undefined,
      showTurns,
      showIntermediate,
    }
  } catch {
    return null
  }
}
