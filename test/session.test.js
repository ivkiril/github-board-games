import test from 'node:test'
import assert from 'node:assert/strict'
import {
  rotatePlayers,
  nextStarterId,
  sessionPoints,
  addSessionScores,
  ensureSession
} from '../src/games/session.js'

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, joinedAt: i }))

test('rotate seats so the chosen starter is first', () => {
  const seated = players(4)
  assert.deepEqual(rotatePlayers(seated, 'p0').map((player) => player.id), ['p0', 'p1', 'p2', 'p3'])
  assert.deepEqual(rotatePlayers(seated, 'p2').map((player) => player.id), ['p2', 'p3', 'p0', 'p1'])
  assert.equal(nextStarterId(seated, 'p0'), 'p1')
  assert.equal(nextStarterId(seated, 'p3'), 'p0')
})

test('ensureSession fills missing scores and starter', () => {
  const room = ensureSession({
    hostId: 'p0',
    players: { p0: players(1)[0], p1: players(2)[1] }
  })
  assert.deepEqual(room.scores, { p0: 0, p1: 0 })
  assert.equal(room.starterId, 'p0')
})

test('individual placement awards 3, 2, 1, then 0', () => {
  const points = sessionPoints({
    game: 'dixit',
    order: ['p0', 'p1', 'p2', 'p3'],
    scores: { p0: 9, p1: 6, p2: 3, p3: 1 }
  })
  assert.deepEqual(points, { p0: 3, p1: 2, p2: 1, p3: 0 })
})

test('tied ranks each get 1 instead of placement points', () => {
  const points = sessionPoints({
    game: 'cah',
    order: ['p0', 'p1', 'p2', 'p3'],
    scores: { p0: 4, p1: 4, p2: 2, p3: 1 }
  })
  assert.deepEqual(points, { p0: 1, p1: 1, p2: 1, p3: 0 })
})

test('take 5 and herd rank fewer penalties higher', () => {
  assert.deepEqual(sessionPoints({
    game: 'take5',
    order: ['p0', 'p1', 'p2'],
    bulls: { p0: 8, p1: 2, p2: 5 }
  }), { p1: 3, p2: 2, p0: 1 })
  assert.deepEqual(sessionPoints({
    game: 'herd',
    order: ['p0', 'p1', 'p2'],
    cows: { p0: 0, p1: 3, p2: 1 }
  }), { p0: 3, p2: 2, p1: 1 })
})

test('color shed ranks the winner first, then fewer cards', () => {
  const points = sessionPoints({
    game: 'uno',
    order: ['p0', 'p1', 'p2'],
    winner: 'p2',
    hands: { p0: [1, 2, 3], p1: [1], p2: [] }
  })
  assert.deepEqual(points, { p2: 3, p1: 2, p0: 1 })
})

test('team and co-op winners get 2 and losers get 0', () => {
  assert.deepEqual(sessionPoints({
    game: 'spyfall',
    order: ['p0', 'p1', 'p2'],
    spy: 'p1',
    winner: 'spy'
  }), { p0: 0, p1: 2, p2: 0 })
  assert.deepEqual(sessionPoints({
    game: 'spyfall',
    order: ['p0', 'p1', 'p2'],
    spy: 'p1',
    winner: 'players'
  }), { p0: 2, p1: 0, p2: 2 })
  assert.deepEqual(sessionPoints({
    game: 'codenames',
    order: ['p0', 'p1', 'p2', 'p3'],
    teams: { red: ['p0', 'p2'], blue: ['p1', 'p3'] },
    winner: 'blue'
  }), { p0: 0, p1: 2, p2: 0, p3: 2 })
  assert.deepEqual(sessionPoints({
    game: 'justone',
    order: ['p0', 'p1', 'p2'],
    score: 5,
    target: 5
  }), { p0: 2, p1: 2, p2: 2 })
  assert.deepEqual(sessionPoints({
    game: 'justone',
    order: ['p0', 'p1', 'p2'],
    score: 3,
    target: 5
  }), { p0: 0, p1: 0, p2: 0 })
})

test('drawing telephone adds nothing', () => {
  assert.deepEqual(sessionPoints({
    game: 'drawphone',
    order: ['p0', 'p1', 'p2']
  }), { p0: 0, p1: 0, p2: 0 })
})

test('session scores accumulate across games', () => {
  const next = addSessionScores({ p0: 3, p1: 1 }, { p0: 2, p1: 0, p2: 2 }, players(3))
  assert.deepEqual(next, { p0: 5, p1: 1, p2: 2 })
})
