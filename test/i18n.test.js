import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeAnswer } from '../src/util.js'
import { startGame, reduceGame } from '../src/games/engine.js'
import { uiKeys, uiTable, matchesCanonical, parseUnoColor, content, setLang, getLang } from '../src/i18n.js'
import justWords from '../src/data/justone-words.json' with { type: 'json' }
import codeWords from '../src/data/codenames-words.json' with { type: 'json' }
import skribbl from '../src/data/skribbl-words.json' with { type: 'json' }
import spectra from '../src/data/wavelength-spectra.json' with { type: 'json' }
import herd from '../src/data/herd-questions.json' with { type: 'json' }
import cah from '../src/data/cah-cards.json' with { type: 'json' }
import locations from '../src/data/spyfall-locations.json' with { type: 'json' }
import bgContent from '../src/data/bg-content.json' with { type: 'json' }

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }))

test('normalizeAnswer keeps Cyrillic letters', () => {
  assert.equal(normalizeAnswer('Ябълка!'), 'ябълка')
  assert.equal(normalizeAnswer('  Червено '), 'червено')
})

test('Bulgarian UI covers every English key', () => {
  const english = uiTable('en')
  const bulgarian = uiTable('bg')
  for (const key of uiKeys()) {
    assert.equal(typeof english[key], 'string')
    assert.equal(typeof bulgarian[key], 'string')
    assert.notEqual(bulgarian[key], '')
  }
})

test('Bulgarian content covers shared game lists', () => {
  const needed = [
    ...justWords,
    ...codeWords,
    ...skribbl.single,
    ...skribbl.phrases,
    ...spectra.basic.flat(),
    ...herd,
    ...cah.black.map((card) => card.text),
    ...cah.white,
    ...locations.flatMap((location) => [location.name, ...location.roles])
  ]
  for (const item of needed) {
    const translated = bgContent.strings[item] || bgContent.strings[item.toLowerCase()]
    assert.ok(translated, `missing Bulgarian for ${item}`)
  }
  for (const location of locations) {
    assert.ok(bgContent.locations[location.id]?.name, `missing location ${location.id}`)
  }
})

test('word guesses accept English or Bulgarian', () => {
  assert.equal(matchesCanonical('apple', 'apple'), true)
  assert.equal(matchesCanonical('ябълка', 'apple'), true)
  assert.equal(matchesCanonical('круша', 'apple'), false)
  let skribblState = startGame('skribbl', players(3))
  const drawer = skribblState.order[skribblState.drawerIndex]
  const guesser = skribblState.order.find((id) => id !== drawer)
  skribblState.word = 'apple'
  skribblState = reduceGame(skribblState, { type: 'GUESS', playerId: guesser, text: 'ябълка' })
  assert.ok(skribblState.guesses[guesser])
})

test('just one rejects a clue that matches the secret in either language', () => {
  let state = startGame('justone', players(3))
  state.words[0] = 'apple'
  const guesser = state.order[state.guesserIndex]
  const other = state.order.find((id) => id !== guesser)
  state = reduceGame(state, { type: 'CLUE', playerId: other, clue: 'ябълка' })
  assert.equal(state.clues[other], undefined)
  state = reduceGame(state, { type: 'CLUE', playerId: other, clue: 'fruit' })
  assert.equal(state.clues[other], 'fruit')
})

test('spyfall location guesses accept Bulgarian names', () => {
  let state = startGame('spyfall', players(3))
  state.locationName = 'Airplane'
  state.spy = 'p0'
  state = reduceGame(state, { type: 'GUESS', playerId: 'p0', location: 'Самолет' })
  assert.equal(state.winner, 'spy')
})

test('uno colors accept Bulgarian names', () => {
  assert.equal(parseUnoColor('red'), 'red')
  assert.equal(parseUnoColor('червено'), 'red')
  assert.equal(parseUnoColor('синьо'), 'blue')
})

test('content switches with language', () => {
  const previous = getLang()
  setLang('en')
  assert.equal(content('apple'), 'apple')
  setLang('bg')
  assert.equal(content('apple'), 'ябълка')
  setLang(previous)
})
