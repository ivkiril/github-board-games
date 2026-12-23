import test from 'node:test'
import assert from 'node:assert/strict'
import { startGame, reduceGame, visibleClues } from '../src/games/engine.js'
import { splitState, mergeView } from '../src/games/privacy.js'
import { gamesForCount } from '../src/catalog.js'

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }))

test('lobby hides games outside the current count', () => {
  assert.equal(gamesForCount(3).some((game) => game.id === 'justone'), true)
  assert.equal(gamesForCount(3).some((game) => game.id === 'codenames'), false)
  assert.equal(gamesForCount(3).some((game) => game.id === 'herd'), false)
  assert.equal(gamesForCount(4).some((game) => game.id === 'codenames'), true)
  assert.equal(gamesForCount(4).some((game) => game.id === 'herd'), true)
  assert.equal(gamesForCount(7).some((game) => game.id === 'justone'), true)
  assert.equal(gamesForCount(8).some((game) => game.id === 'justone'), false)
  assert.equal(gamesForCount(8).some((game) => game.id === 'codenames'), true)
  assert.equal(gamesForCount(9).some((game) => game.id === 'codenames'), false)
  assert.equal(gamesForCount(10).length, 9)
})

test('short modes start for every game', () => {
  for (const id of ['dixit', 'spyfall', 'wavelength', 'take5', 'uno', 'cah', 'skribbl', 'drawphone', 'justone', 'codenames', 'herd']) {
    const state = startGame(id, players(id === 'codenames' || id === 'herd' ? 4 : 3))
    assert.equal(state.game, id)
  }
  assert.equal(startGame('dixit', players(3)).maxRounds, 3)
  assert.equal(startGame('justone', players(3)).words.length, 5)
  assert.equal(startGame('spyfall', players(3)).duration, 6 * 60 * 1000)
  assert.equal(startGame('take5', players(3)).hands.p0.length, 10)
})

test('hidden information stays off the public table', () => {
  const spy = startGame('spyfall', players(3))
  const spySplit = splitState(spy)
  assert.equal(spySplit.publicState.spy, undefined)
  assert.equal(spySplit.publicState.locationName, undefined)
  assert.ok(spySplit.privates.p0.role)

  const uno = startGame('uno', players(3))
  const unoSplit = splitState(uno)
  assert.equal(unoSplit.publicState.hands, undefined)
  assert.equal(unoSplit.privates.p1.hand.length, 7)
  const view = mergeView(unoSplit.publicState, unoSplit.privates.p1, 'p1')
  assert.equal(view.hands.p1.length, 7)
  assert.equal(view.hands.p0, undefined)

  const codes = startGame('codenames', players(4))
  const codeSplit = splitState(codes)
  assert.equal(codeSplit.publicState.board[0].type, null)
  assert.ok(codeSplit.privates.p0.board[0].type)

  const wave = startGame('wavelength', players(3))
  const waveSplit = splitState(wave)
  assert.equal(waveSplit.publicState.target, undefined)
  assert.equal(waveSplit.privates.p0.target, wave.target)
  assert.equal(waveSplit.privates.p1.target, null)
})

test('just one cancels duplicate clues', () => {
  let state = startGame('justone', players(3))
  state = reduceGame(state, { type: 'CLUE', playerId: 'p1', clue: 'Ocean' })
  state = reduceGame(state, { type: 'CLUE', playerId: 'p2', clue: 'ocean' })
  assert.equal(state.phase, 'guess')
  assert.deepEqual(visibleClues(state), [])
})

test('herd gives a cow to the odd answer', () => {
  let state = startGame('herd', players(4))
  state = reduceGame(state, { type: 'ANSWER', playerId: 'p0', text: 'cat' })
  state = reduceGame(state, { type: 'ANSWER', playerId: 'p1', text: 'cat' })
  state = reduceGame(state, { type: 'ANSWER', playerId: 'p2', text: 'cat' })
  state = reduceGame(state, { type: 'ANSWER', playerId: 'p3', text: 'dog' })
  assert.equal(state.cows.p3, 1)
  assert.equal(state.cows.p0, 0)
})
