import test from 'node:test'
import assert from 'node:assert/strict'
import {
  IDLE_MS,
  PRESENCE_MS,
  UNDERFILLED_MS,
  livePlayerCount,
  shouldExpireRoom
} from '../src/room-expiry.js'

const now = 1_800_000_000_000

function player(id, lastSeen) {
  return { id, name: id, joinedAt: now - UNDERFILLED_MS, lastSeen }
}

function room(players, extra = {}) {
  return {
    id: 'ABCD',
    hostSeenAt: extra.hostSeenAt ?? now,
    updatedAt: extra.updatedAt ?? now,
    createdAt: extra.createdAt ?? now - UNDERFILLED_MS,
    underfilledSince: extra.underfilledSince,
    players
  }
}

test('two live players stay before one underfilled hour', () => {
  const current = room({
    a: player('a', now),
    b: player('b', now)
  }, { underfilledSince: now - UNDERFILLED_MS + 60_000 })
  assert.equal(livePlayerCount(current, now), 2)
  assert.equal(shouldExpireRoom(current, now), false)
})

test('two live players expire after one underfilled hour', () => {
  const current = room({
    a: player('a', now),
    b: player('b', now)
  }, { underfilledSince: now - UNDERFILLED_MS })
  assert.equal(shouldExpireRoom(current, now), true)
})

test('three live players with fresh heartbeats stay', () => {
  const current = room({
    a: player('a', now),
    b: player('b', now),
    c: player('c', now)
  }, {
    createdAt: now - IDLE_MS,
    underfilledSince: now - UNDERFILLED_MS,
    hostSeenAt: now,
    updatedAt: now - IDLE_MS
  })
  assert.equal(livePlayerCount(current, now), 3)
  assert.equal(shouldExpireRoom(current, now), false)
})

test('four hours with no activity expires the room', () => {
  const stale = now - IDLE_MS
  const current = room({
    a: player('a', stale),
    b: player('b', stale),
    c: player('c', stale)
  }, {
    hostSeenAt: stale,
    updatedAt: stale,
    underfilledSince: null
  })
  assert.equal(shouldExpireRoom(current, now), true)
})

test('a stale lastSeen does not count as in', () => {
  const current = room({
    a: player('a', now),
    b: player('b', now),
    c: player('c', now - PRESENCE_MS - 1)
  }, { underfilledSince: now - UNDERFILLED_MS })
  assert.equal(livePlayerCount(current, now), 2)
  assert.equal(shouldExpireRoom(current, now), true)
})
