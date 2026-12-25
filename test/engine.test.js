import test from 'node:test'
import assert from 'node:assert/strict'
import { startGame, reduceGame, dropPlayer, visibleClues } from '../src/games/engine.js'
import { splitState, mergeView } from '../src/games/privacy.js'
import { gamesForCount } from '../src/catalog.js'

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }))

test('every listed game fits a 3 to 10 player room', () => {
  assert.equal(gamesForCount(3).some((game) => game.id === 'justone'), true)
  assert.equal(gamesForCount(3).some((game) => game.id === 'codenames'), true)
  assert.equal(gamesForCount(3).some((game) => game.id === 'herd'), true)
  assert.equal(gamesForCount(7).some((game) => game.id === 'justone'), true)
  assert.equal(gamesForCount(8).some((game) => game.id === 'justone'), false)
  assert.equal(gamesForCount(8).some((game) => game.id === 'codenames'), true)
  assert.equal(gamesForCount(9).some((game) => game.id === 'codenames'), true)
  assert.equal(gamesForCount(10).some((game) => game.id === 'herd'), true)
  assert.equal(gamesForCount(3).length, 11)
  assert.equal(gamesForCount(10).length, 10)
})

test('short modes start for every game', () => {
  for (const id of ['dixit', 'spyfall', 'wavelength', 'take5', 'uno', 'cah', 'skribbl', 'drawphone', 'justone', 'codenames', 'herd']) {
    const state = startGame(id, players(3))
    assert.equal(state.game, id)
  }
  assert.equal(startGame('dixit', players(3)).maxRounds, 3)
  const dixitDeck = startGame('dixit', players(3))
  const dixitIds = [...Object.values(dixitDeck.hands).flat(), ...dixitDeck.deck].sort((a, b) => a - b)
  assert.equal(dixitIds.length, 336)
  assert.deepEqual(dixitIds, Array.from({ length: 336 }, (_, i) => i + 1))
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

  let dixit = startGame('dixit', players(3))
  dixit = reduceGame(dixit, { type: 'CLUE', playerId: 'p0', clue: 'river', card: dixit.hands.p0[0] })
  const dixitSplit = splitState(dixit)
  assert.equal(dixitSplit.publicState.played, undefined)
  assert.equal(dixitSplit.publicState.table, undefined)
  assert.equal(dixitSplit.publicState.tableCount, 1)
  assert.deepEqual(dixitSplit.publicState.playedIds, ['p0'])
})

test('just one cancels duplicate clues', () => {
  let state = startGame('justone', players(3))
  state = reduceGame(state, { type: 'CLUE', playerId: 'p1', clue: 'Ocean' })
  state = reduceGame(state, { type: 'CLUE', playerId: 'p2', clue: 'ocean' })
  assert.equal(state.phase, 'guess')
  assert.deepEqual(visibleClues(state), [])
})

test('a second play, vote, or guess from the same player is ignored', () => {
  let dixit = startGame('dixit', players(3))
  const storyCard = dixit.hands.p0[0]
  dixit = reduceGame(dixit, { type: 'CLUE', playerId: 'p0', clue: 'river', card: storyCard })
  dixit = reduceGame(dixit, { type: 'CLUE', playerId: 'p0', clue: 'again', card: dixit.hands.p0[0] })
  assert.equal(dixit.clue, 'river')
  const first = dixit.hands.p1[0]
  const second = dixit.hands.p1[1]
  dixit = reduceGame(dixit, { type: 'PLAY', playerId: 'p1', card: first })
  dixit = reduceGame(dixit, { type: 'PLAY', playerId: 'p1', card: second })
  assert.equal(dixit.played.p1, first)
  dixit = reduceGame(dixit, { type: 'PLAY', playerId: 'p2', card: dixit.hands.p2[0] })
  assert.equal(dixit.phase, 'vote')
  const voteCard = dixit.played.p0
  dixit = reduceGame(dixit, { type: 'VOTE', playerId: 'p1', card: voteCard })
  dixit = reduceGame(dixit, { type: 'VOTE', playerId: 'p1', card: dixit.played.p2 })
  assert.equal(dixit.votes.p1, voteCard)
  assert.equal(dixit.phase, 'vote')

  let spy = startGame('spyfall', players(3))
  spy = reduceGame(spy, { type: 'ACCUSE', playerId: 'p0', target: 'p1' })
  spy = reduceGame(spy, { type: 'VOTE_ACCUSE', playerId: 'p1', yes: true })
  assert.equal(spy.votes.p1, undefined)
  spy = reduceGame(spy, { type: 'VOTE_ACCUSE', playerId: 'p0', yes: true })
  spy = reduceGame(spy, { type: 'VOTE_ACCUSE', playerId: 'p0', yes: false })
  assert.equal(spy.votes.p0, true)
  assert.equal(spy.phase, 'accused')

  let wave = startGame('wavelength', players(3))
  wave = reduceGame(wave, { type: 'CLUE', playerId: 'p0', clue: 'warm' })
  wave = reduceGame(wave, { type: 'GUESS', playerId: 'p1', value: 10 })
  wave = reduceGame(wave, { type: 'GUESS', playerId: 'p1', value: 90 })
  assert.equal(wave.guesses.p1, 10)
  assert.equal(wave.phase, 'guess')
  wave = reduceGame(wave, { type: 'GUESS', playerId: 'p2', value: 40 })
  assert.equal(wave.phase, 'reveal')
  assert.equal(typeof wave.points.p1, 'number')
  assert.equal(typeof wave.points.p2, 'number')
})

test('take 5 cannot play twice in one trick', () => {
  let state = startGame('take5', players(3))
  const first = state.hands.p0[0]
  const second = state.hands.p0[1]
  state = reduceGame(state, { type: 'PLAY', playerId: 'p0', card: first })
  const left = state.hands.p0.length
  state = reduceGame(state, { type: 'PLAY', playerId: 'p0', card: second })
  assert.equal(state.played.p0, first)
  assert.equal(state.hands.p0.length, left)
  assert.equal(state.phase, 'play')
})

test('wavelength waits for every guess', () => {
  let state = startGame('wavelength', players(3))
  state = reduceGame(state, { type: 'CLUE', playerId: 'p0', clue: 'night' })
  state = reduceGame(state, { type: 'GUESS', playerId: 'p1', value: 22 })
  assert.equal(state.phase, 'guess')
  assert.equal(state.guesses.p2, undefined)
})

test('draw and guess undo removes the last stroke', () => {
  let state = startGame('skribbl', players(3))
  const drawer = state.order[state.drawerIndex]
  state = reduceGame(state, { type: 'STROKE', playerId: drawer, stroke: [{ x: 1, y: 1 }, { x: 2, y: 2 }] })
  state = reduceGame(state, { type: 'STROKE', playerId: drawer, stroke: [{ x: 3, y: 3 }, { x: 4, y: 4 }] })
  state = reduceGame(state, { type: 'UNDO', playerId: drawer })
  assert.equal(state.strokes.length, 1)
  state = reduceGame(state, { type: 'UNDO', playerId: state.order.find((id) => id !== drawer) })
  assert.equal(state.strokes.length, 1)
  state = reduceGame(state, { type: 'UNDO', playerId: drawer })
  assert.equal(state.strokes.length, 0)
  state = reduceGame(state, { type: 'UNDO', playerId: drawer })
  assert.equal(state.strokes.length, 0)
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

test('herd and a one-player codenames team work with 3 players', () => {
  let herd = startGame('herd', players(3))
  herd = reduceGame(herd, { type: 'ANSWER', playerId: 'p0', text: 'cat' })
  herd = reduceGame(herd, { type: 'ANSWER', playerId: 'p1', text: 'cat' })
  herd = reduceGame(herd, { type: 'ANSWER', playerId: 'p2', text: 'dog' })
  assert.equal(herd.phase, 'reveal')
  assert.equal(herd.cows.p2, 1)

  let codes = startGame('codenames', players(3))
  assert.deepEqual(codes.teams.blue, ['p1'])
  codes.turn = 'blue'
  codes = reduceGame(codes, { type: 'CLUE', playerId: 'p1', word: 'ocean', count: 1 })
  assert.equal(codes.phase, 'guess')
  const index = codes.board.findIndex((card) => !card.revealed)
  codes = reduceGame(codes, { type: 'GUESS', playerId: 'p1', index })
  assert.equal(codes.board[index].revealed, true)
})

test('dropping a waiting player lets the round finish', () => {
  let dixit = startGame('dixit', players(4))
  dixit = reduceGame(dixit, { type: 'CLUE', playerId: 'p0', clue: 'river', card: dixit.hands.p0[0] })
  dixit = reduceGame(dixit, { type: 'PLAY', playerId: 'p1', card: dixit.hands.p1[0] })
  dixit = reduceGame(dixit, { type: 'PLAY', playerId: 'p2', card: dixit.hands.p2[0] })
  assert.equal(dixit.phase, 'play')
  dixit = dropPlayer(dixit, 'p3')
  assert.equal(dixit.phase, 'vote')
  assert.deepEqual(dixit.order, ['p0', 'p1', 'p2'])

  let herd = startGame('herd', players(4))
  herd = reduceGame(herd, { type: 'ANSWER', playerId: 'p0', text: 'cat' })
  herd = reduceGame(herd, { type: 'ANSWER', playerId: 'p1', text: 'cat' })
  herd = reduceGame(herd, { type: 'ANSWER', playerId: 'p2', text: 'dog' })
  herd = dropPlayer(herd, 'p3')
  assert.equal(herd.phase, 'reveal')
})

test('dropping the unique actor hands the role to the next player', () => {
  let dixit = startGame('dixit', players(3))
  dixit = dropPlayer(dixit, 'p0')
  assert.equal(dixit.storyteller, 'p1')
  assert.equal(dixit.phase, 'clue')

  let wave = startGame('wavelength', players(3))
  wave = dropPlayer(wave, 'p0')
  assert.equal(wave.psychic, 'p1')
  assert.equal(wave.phase, 'clue')

  let spy = startGame('spyfall', players(3))
  spy.spy = 'p2'
  spy = dropPlayer(spy, 'p2')
  assert.equal(spy.phase, 'done')
  assert.equal(spy.winner, 'players')
})
