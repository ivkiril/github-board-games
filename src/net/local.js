import { nextUnderfilledSince, shouldExpireRoom } from '../room-expiry.js'

const KEY = 'party-games-store'

function empty() {
  return { rooms: {}, privates: {}, secrets: {}, intents: {} }
}

const memory = { store: null, player: '' }

function storedGet(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return key === KEY ? memory.store : memory.player
  }
}

function storedSet(key, value) {
  if (key === KEY) memory.store = value
  else memory.player = value
  try {
    localStorage.setItem(key, value)
  } catch {
    // Local rooms still work for this tab if storage is blocked.
  }
}

function load() {
  try {
    return { ...empty(), ...JSON.parse(storedGet(KEY) || memory.store || '{}') }
  } catch {
    return empty()
  }
}

function sweep(store, now = Date.now()) {
  let changed = false
  Object.keys(store.rooms || {}).forEach((id) => {
    const room = store.rooms[id]
    const next = { ...room, underfilledSince: nextUnderfilledSince(room, now) }
    if (shouldExpireRoom(next, now)) {
      delete store.rooms[id]
      delete store.privates[id]
      delete store.secrets[id]
      delete store.intents[id]
      changed = true
    } else if (room.underfilledSince !== next.underfilledSince) {
      store.rooms[id] = next
      changed = true
    }
  })
  return changed
}

function save(store) {
  storedSet(KEY, JSON.stringify(store))
  bus?.postMessage({ t: Date.now() })
  listeners.forEach((fn) => fn())
}

const listeners = new Set()
const bus = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(KEY)
if (bus) bus.onmessage = () => listeners.forEach((fn) => fn())
window.addEventListener('storage', () => listeners.forEach((fn) => fn()))

function watch(read, onChange) {
  const emit = () => onChange(structuredClone(read(load())))
  listeners.add(emit)
  emit()
  return () => listeners.delete(emit)
}

export function localBackend() {
  return {
    kind: 'local',
    async signIn() {
      let id = storedGet('party-player') || memory.player
      if (!id) {
        id = 'p' + Math.random().toString(36).slice(2, 10)
        storedSet('party-player', id)
      }
      const store = load()
      if (sweep(store)) save(store)
      return id
    },
    async expireRooms() {
      const store = load()
      if (sweep(store)) save(store)
    },
    async readRoom(roomId) {
      const store = load()
      if (sweep(store)) save(store)
      return structuredClone(store.rooms[roomId] || null)
    },
    watchRoom(roomId, onChange) {
      return watch((store) => {
        if (sweep(store)) save(store)
        return store.rooms[roomId] || null
      }, onChange)
    },
    async createRoom(room, password) {
      if (!String(password || '').trim()) throw new Error('home.needPassword')
      const store = load()
      sweep(store)
      store.rooms[room.id] = room
      save(store)
    },
    async writeRoom(room) {
      const store = load()
      store.rooms[room.id] = room
      save(store)
    },
    async touchRoom(room) {
      const store = load()
      const current = store.rooms[room.id]
      if (!current) return
      current.players = room.players
      current.hostId = room.hostId
      current.hostSeenAt = room.hostSeenAt
      save(store)
    },
    watchPrivate(roomId, playerId, onChange) {
      return watch((store) => store.privates[roomId]?.[playerId] || null, onChange)
    },
    async writePrivate(roomId, playerId, data) {
      const store = load()
      store.privates[roomId] = store.privates[roomId] || {}
      store.privates[roomId][playerId] = data
      save(store)
    },
    watchSecret(roomId, onChange) {
      return watch((store) => store.secrets[roomId] || null, onChange)
    },
    async writeSecret(roomId, data) {
      const store = load()
      store.secrets[roomId] = data
      save(store)
    },
    watchIntents(roomId, onChange) {
      return watch((store) => store.intents[roomId] || [], onChange)
    },
    async addIntent(roomId, intent) {
      const store = load()
      store.intents[roomId] = store.intents[roomId] || []
      store.intents[roomId].push(intent)
      save(store)
    },
    async deleteIntent(roomId, intentId) {
      const store = load()
      store.intents[roomId] = (store.intents[roomId] || []).filter((item) => item.id !== intentId)
      save(store)
    }
  }
}
