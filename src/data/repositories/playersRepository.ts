import { db, type Player, generateId, now } from '../db'
import { markDataDirty } from './backupIntegration'

export const playersRepository = {
  async getAll(): Promise<Player[]> {
    return db.players.filter((p) => !p.deletedAt).sortBy('name')
  },

  async getById(id: string): Promise<Player | undefined> {
    const player = await db.players.get(id)
    return player && !player.deletedAt ? player : undefined
  },

  async create(data: {
    name: string
    color: string
    avatarType: 'initial' | 'icon' | 'image'
    avatarValue: string
  }): Promise<Player> {
    const player: Player = {
      id: generateId(),
      ...data,
      createdAt: now(),
      updatedAt: now(),
    }

    await db.players.add(player)
    markDataDirty()
    return player
  },

  async update(id: string, data: Partial<Omit<Player, 'id' | 'createdAt'>>): Promise<void> {
    await db.players.update(id, {
      ...data,
      updatedAt: now(),
    })
    markDataDirty()
  },

  async softDelete(id: string): Promise<void> {
    await db.players.update(id, {
      deletedAt: now(),
      updatedAt: now(),
    })
    markDataDirty()
  },

  async hardDelete(id: string): Promise<void> {
    await db.players.delete(id)
    markDataDirty()
  },
}
