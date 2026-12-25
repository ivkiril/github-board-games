import { createClient } from '@supabase/supabase-js'

function roomFromRow(row) {
  if (!row) return null
  return {
    id: row.id,
    hostId: row.host_id,
    hostSeenAt: row.host_seen_at,
    players: row.players,
    gameId: row.game_id,
    statePublic: row.state_public,
    scores: row.scores || {},
    starterId: row.starter_id || null,
    banned: row.banned || {},
    updatedAt: row.updated_at
  }
}

function rowFromRoom(room) {
  return {
    id: room.id,
    host_id: room.hostId,
    host_seen_at: room.hostSeenAt,
    players: room.players,
    game_id: room.gameId,
    state_public: room.statePublic,
    scores: room.scores || {},
    starter_id: room.starterId || null,
    banned: room.banned || {},
    updated_at: room.updatedAt
  }
}

const memoryAuth = new Map()

function authStorage() {
  return {
    getItem(key) {
      try {
        const value = localStorage.getItem(key)
        if (value != null) return value
      } catch {
        // Fall through to the in-memory session.
      }
      return memoryAuth.has(key) ? memoryAuth.get(key) : null
    },
    setItem(key, value) {
      memoryAuth.set(key, String(value))
      try {
        localStorage.setItem(key, value)
      } catch {
        // Keep the session in memory when the browser blocks storage.
      }
    },
    removeItem(key) {
      memoryAuth.delete(key)
      try {
        localStorage.removeItem(key)
      } catch {
        // Ignore blocked storage.
      }
    }
  }
}

export function supabaseBackend(config) {
  const client = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storage: authStorage()
    }
  })

  function watchTable(table, filter, read, onChange) {
    let stopped = false
    const load = async () => {
      try {
        const next = await read()
        if (!stopped) onChange(next)
      } catch {
        // Keep the last good snapshot; the room poll retries.
      }
    }
    load()
    const channel = client
      .channel(`${table}-${filter}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter }, load)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') load()
      })
    return () => {
      stopped = true
      client.removeChannel(channel)
    }
  }

  return {
    kind: 'supabase',
    async signIn() {
      const { data } = await client.auth.getSession()
      const sessionUser = data.session?.user
      if (sessionUser?.id) {
        try {
          const current = await client.auth.getUser()
          if (!current.error && current.data.user?.id) return current.data.user.id
        } catch {
          // Phone wake-up can fail the user check; keep the cached session.
        }
        return sessionUser.id
      }
      const signed = await client.auth.signInAnonymously()
      if (signed.error) throw signed.error
      return signed.data.user.id
    },
    async expireRooms() {
      const { error } = await client.rpc('expire_rooms')
      if (error) throw error
    },
    async readRoom(roomId) {
      const { data, error } = await client.from('rooms').select('*').eq('id', roomId).maybeSingle()
      if (error) throw error
      return roomFromRow(data)
    },
    watchRoom(roomId, onChange) {
      return watchTable('rooms', `id=eq.${roomId}`, () => this.readRoom(roomId), onChange)
    },
    async createRoom(room, password) {
      const { error } = await client.rpc('create_room', {
        p_id: room.id,
        p_password: password,
        p_host_seen_at: room.hostSeenAt,
        p_players: room.players,
        p_updated_at: room.updatedAt,
        p_scores: room.scores || {},
        p_starter_id: room.starterId || null
      })
      if (error) throw error
    },
    async writeRoom(room) {
      const { error } = await client.from('rooms').update(rowFromRoom(room)).eq('id', room.id)
      if (error) throw error
    },
    async touchRoom(room) {
      const { error } = await client.from('rooms').update({
        players: room.players,
        host_id: room.hostId,
        host_seen_at: room.hostSeenAt
      }).eq('id', room.id)
      if (error) throw error
    },
    watchPrivate(roomId, playerId, onChange) {
      return watchTable('room_private', `room_id=eq.${roomId}`, async () => {
        const { data } = await client.from('room_private').select('data').eq('room_id', roomId).eq('player_id', playerId).maybeSingle()
        return data?.data || null
      }, onChange)
    },
    async writePrivate(roomId, playerId, payload) {
      const { error } = await client.from('room_private').upsert({ room_id: roomId, player_id: playerId, data: payload })
      if (error) throw error
    },
    watchSecret(roomId, onChange) {
      return watchTable('room_secrets', `room_id=eq.${roomId}`, async () => {
        const { data } = await client.from('room_secrets').select('data').eq('room_id', roomId).maybeSingle()
        return data?.data || null
      }, onChange)
    },
    async writeSecret(roomId, payload) {
      const { error } = await client.from('room_secrets').upsert({ room_id: roomId, data: payload })
      if (error) throw error
    },
    watchIntents(roomId, onChange) {
      return watchTable('room_intents', `room_id=eq.${roomId}`, async () => {
        const { data } = await client.from('room_intents').select('*').eq('room_id', roomId).order('at')
        return (data || []).map((row) => ({ id: row.id, playerId: row.player_id, action: row.action, at: row.at }))
      }, onChange)
    },
    async addIntent(roomId, intent) {
      const { error } = await client.from('room_intents').insert({
        room_id: roomId,
        player_id: intent.playerId,
        action: intent.action,
        at: intent.at
      })
      if (error) throw error
    },
    async deleteIntent(roomId, intentId) {
      const { error } = await client.from('room_intents').delete().eq('id', intentId).eq('room_id', roomId)
      if (error) throw error
    }
  }
}
