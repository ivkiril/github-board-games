const KEY = 'party-games-store'

function empty() {
  return { rooms: {}, privates: {}, secrets: {}, intents: {} }
}

function load() {
  try {
    return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return empty()
  }
}

function save(store) {
  localStorage.setItem(KEY, JSON.stringify(store))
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
      let id = localStorage.getItem('party-player')
      if (!id) {
        id = 'p' + Math.random().toString(36).slice(2, 10)
        localStorage.setItem('party-player', id)
      }
      return id
    },
    async readRoom(roomId) {
      return structuredClone(load().rooms[roomId] || null)
    },
    watchRoom(roomId, onChange) {
      return watch((store) => store.rooms[roomId] || null, onChange)
    },
    async createRoom(room, password) {
      if (!String(password || '').trim()) throw new Error('home.needPassword')
      const store = load()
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
