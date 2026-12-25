export const PRESENCE_MS = 60_000
export const UNDERFILLED_MS = 60 * 60_000
export const IDLE_MS = 4 * 60 * 60_000

export function livePlayerCount(room, now = Date.now()) {
  return Object.values(room?.players || {}).filter((player) => (player?.lastSeen || 0) >= now - PRESENCE_MS).length
}

export function lastActivityAt(room) {
  const seen = Object.values(room?.players || {}).map((player) => player?.lastSeen || 0)
  return Math.max(room?.hostSeenAt || 0, room?.updatedAt || 0, 0, ...seen)
}

export function nextUnderfilledSince(room, now = Date.now()) {
  if (livePlayerCount(room, now) >= 3) return null
  if (room?.underfilledSince != null) return room.underfilledSince
  return lastActivityAt(room) || room?.createdAt || now
}

export function shouldExpireRoom(room, now = Date.now()) {
  if (!room) return false
  const activity = lastActivityAt(room)
  if (activity && now - activity >= IDLE_MS) return true
  if (livePlayerCount(room, now) >= 3) return false
  const since = nextUnderfilledSince(room, now)
  return since != null && now - since >= UNDERFILLED_MS
}

export function sweepExpiredRooms(rooms, now = Date.now()) {
  const kept = {}
  const expired = []
  Object.entries(rooms || {}).forEach(([id, room]) => {
    const next = { ...room, underfilledSince: nextUnderfilledSince(room, now) }
    if (shouldExpireRoom(next, now)) expired.push(id)
    else kept[id] = next
  })
  return { kept, expired }
}
