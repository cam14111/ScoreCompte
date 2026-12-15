export const PLAYER_NAME_MAX = 10

// Conserver les anciens profils même si leur nom dépasse la nouvelle limite.
export function validPlayerName(name: string, original?: string) {
  const clean = name.trim()
  return clean.length > 0 && (clean === original || clean.length <= PLAYER_NAME_MAX)
}
