const INDIVIDUAL = new Set(['dixit', 'wavelength', 'take5', 'uno', 'cah', 'skribbl', 'herd'])
const TEAM = new Set(['spyfall', 'codenames', 'justone'])

export function ensureSession(room) {
  if (!room) return room
  const players = Object.values(room.players || {}).sort((a, b) => a.joinedAt - b.joinedAt)
  room.scores = { ...(room.scores || {}) }
  players.forEach((player) => {
    if (room.scores[player.id] == null) room.scores[player.id] = 0
  })
  if (!room.starterId || !room.players?.[room.starterId]) {
    room.starterId = players[0]?.id || room.hostId || null
  }
  if (!room.banned || typeof room.banned !== 'object') room.banned = {}
  return room
}

export function rotatePlayers(players, starterId) {
  const list = (players || []).slice()
  const index = list.findIndex((player) => player.id === starterId)
  if (index <= 0) return list
  return list.slice(index).concat(list.slice(0, index))
}

export function nextStarterId(players, starterId) {
  const list = players || []
  if (!list.length) return starterId || null
  const index = list.findIndex((player) => player.id === starterId)
  const from = index < 0 ? 0 : index
  return list[(from + 1) % list.length].id
}

export function addSessionScores(scores, gained, players) {
  const next = { ...(scores || {}) }
  ;(players || []).forEach((player) => {
    next[player.id] = (next[player.id] || 0) + (gained?.[player.id] || 0)
  })
  return next
}

export function sessionPoints(state) {
  if (!state?.order?.length) return {}
  const points = Object.fromEntries(state.order.map((id) => [id, 0]))
  if (INDIVIDUAL.has(state.game)) return placementPoints(state)
  if (state.game === 'spyfall') return spyfallPoints(state, points)
  if (state.game === 'codenames') return codenamesPoints(state, points)
  if (state.game === 'justone') return justOnePoints(state, points)
  return points
}

function placementPoints(state) {
  const values = individualValues(state)
  const lowerBetter = state.game === 'take5' || state.game === 'herd' || state.game === 'uno'
  const ranked = state.order
    .map((id) => ({ id, value: values[id] }))
    .sort((a, b) => lowerBetter ? a.value - b.value : b.value - a.value)
  const points = {}
  let index = 0
  while (index < ranked.length) {
    let end = index + 1
    while (end < ranked.length && ranked[end].value === ranked[index].value) end += 1
    const rank = index + 1
    const tied = end - index > 1
    const award = tied ? 1 : rank === 1 ? 3 : rank === 2 ? 2 : rank === 3 ? 1 : 0
    for (let i = index; i < end; i++) points[ranked[i].id] = award
    index = end
  }
  return points
}

function individualValues(state) {
  if (state.game === 'take5') return { ...(state.bulls || state.scores || {}) }
  if (state.game === 'herd') return { ...(state.cows || {}) }
  if (state.game === 'uno') {
    return Object.fromEntries(state.order.map((id) => {
      if (id === state.winner) return [id, -1]
      const hand = state.hands?.[id]
      const count = Array.isArray(hand) ? hand.length : (state.handCounts?.[id] ?? 99)
      return [id, count]
    }))
  }
  return { ...(state.scores || {}) }
}

function spyfallPoints(state, points) {
  const spyWon = state.winner === 'spy'
  state.order.forEach((id) => {
    const isSpy = id === state.spy
    points[id] = spyWon === isSpy ? 2 : 0
  })
  return points
}

function codenamesPoints(state, points) {
  const winners = new Set(state.teams?.[state.winner] || [])
  state.order.forEach((id) => {
    points[id] = winners.has(id) ? 2 : 0
  })
  return points
}

function justOnePoints(state, points) {
  const won = (state.score || 0) >= (state.target || 5)
  state.order.forEach((id) => {
    points[id] = won ? 2 : 0
  })
  return points
}
