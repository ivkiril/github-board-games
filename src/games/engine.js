import { shuffle, pick, normalizeAnswer, now } from '../util.js'
import { matchesCanonical } from '../i18n.js'
import locations from '../data/spyfall-locations.json' with { type: 'json' }
import spectra from '../data/wavelength-spectra.json' with { type: 'json' }
import justWords from '../data/justone-words.json' with { type: 'json' }
import codeWords from '../data/codenames-words.json' with { type: 'json' }
import skribbl from '../data/skribbl-words.json' with { type: 'json' }
import cah from '../data/cah-cards.json' with { type: 'json' }
import herdQuestions from '../data/herd-questions.json' with { type: 'json' }

const COLORS = ['red', 'yellow', 'green', 'blue']

function cards(count) {
  return Array.from({ length: count }, (_, i) => i + 1)
}

function palette(seed) {
  const hues = [18, 42, 160, 200, 280, 330, 90, 220]
  const h = hues[seed % hues.length]
  return `linear-gradient(${40 + (seed % 80)}deg, hsl(${h} 70% 42%), hsl(${(h + 40) % 360} 80% 62%))`
}

export function startGame(id, players) {
  const ids = players.map((p) => p.id)
  if (id === 'dixit') return startDixit(ids)
  if (id === 'spyfall') return startSpyfall(ids)
  if (id === 'wavelength') return startWavelength(ids)
  if (id === 'take5') return startTake5(ids)
  if (id === 'uno') return startUno(ids)
  if (id === 'cah') return startCah(ids)
  if (id === 'skribbl') return startSkribbl(ids)
  if (id === 'drawphone') return startDrawphone(ids)
  if (id === 'justone') return startJustOne(ids)
  if (id === 'codenames') return startCodenames(ids)
  if (id === 'herd') return startHerd(ids)
  throw new Error('Unknown game')
}

export function reduceGame(state, action) {
  const next = structuredClone(state)
  const handlers = {
    dixit: reduceDixit,
    spyfall: reduceSpyfall,
    wavelength: reduceWavelength,
    take5: reduceTake5,
    uno: reduceUno,
    cah: reduceCah,
    skribbl: reduceSkribbl,
    drawphone: reduceDrawphone,
    justone: reduceJustOne,
    codenames: reduceCodenames,
    herd: reduceHerd
  }
  return handlers[next.game](next, action)
}

function startDixit(ids) {
  const deck = shuffle(cards(84))
  const hands = {}
  ids.forEach((id) => { hands[id] = [] })
  for (let i = 0; i < 6; i++) ids.forEach((id) => hands[id].push(deck.pop()))
  return {
    game: 'dixit',
    phase: 'clue',
    storyteller: ids[0],
    order: ids,
    clue: '',
    hands,
    deck,
    played: {},
    votes: {},
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    round: 1,
    maxRounds: 3,
    reveal: null
  }
}

function reduceDixit(state, action) {
  const { type, playerId } = action
  if (type === 'CLUE' && playerId === state.storyteller && state.phase === 'clue') {
    const clue = String(action.clue || '').trim()
    const card = Number(action.card)
    if (!clue || !state.hands[playerId]?.includes(card)) return state
    state.clue = clue
    state.played[playerId] = card
    state.hands[playerId] = state.hands[playerId].filter((c) => c !== card)
    state.phase = 'play'
  }
  if (type === 'PLAY' && state.phase === 'play' && playerId !== state.storyteller) {
    const card = Number(action.card)
    if (state.hands[playerId]?.includes(card) && !state.played[playerId]) {
      state.played[playerId] = card
      state.hands[playerId] = state.hands[playerId].filter((c) => c !== card)
    }
    if (Object.keys(state.played).length === state.order.length) state.phase = 'vote'
  }
  if (type === 'VOTE' && state.phase === 'vote' && playerId !== state.storyteller && state.votes[playerId] == null) {
    const card = Number(action.card)
    if (state.played[playerId] !== card && Object.values(state.played).includes(card)) state.votes[playerId] = card
    if (Object.keys(state.votes).length === state.order.length - 1) scoreDixit(state)
  }
  if (type === 'NEXT' && playerId === state.storyteller && state.phase === 'scored') nextDixit(state)
  return state
}

function scoreDixit(state) {
  const storyCard = state.played[state.storyteller]
  const votes = Object.values(state.votes)
  const correct = votes.filter((card) => card === storyCard).length
  const others = state.order.filter((id) => id !== state.storyteller)
  if (correct === 0 || correct === others.length) {
    others.forEach((id) => { state.scores[id] += 2 })
  } else {
    state.scores[state.storyteller] += 3
    Object.entries(state.votes).forEach(([id, card]) => {
      if (card === storyCard) state.scores[id] += 3
    })
  }
  Object.entries(state.played).forEach(([owner, card]) => {
    if (owner === state.storyteller) return
    const earned = votes.filter((vote) => vote === card).length
    state.scores[owner] += earned
  })
  state.reveal = { ...state.played }
  state.phase = 'scored'
}

function nextDixit(state) {
  if (state.round >= state.maxRounds) {
    state.phase = 'done'
    return
  }
  state.order.forEach((id) => {
    if (state.deck.length) state.hands[id].push(state.deck.pop())
  })
  const index = state.order.indexOf(state.storyteller)
  state.storyteller = state.order[(index + 1) % state.order.length]
  state.played = {}
  state.votes = {}
  state.clue = ''
  state.reveal = null
  state.round += 1
  state.phase = 'clue'
}

function startSpyfall(ids) {
  const location = pick(locations)
  const spy = pick(ids)
  const roles = shuffle(location.roles)
  const privateRoles = {}
  ids.forEach((id, index) => {
    privateRoles[id] = id === spy ? { spy: true, role: 'Spy' } : { spy: false, role: roles[index % roles.length], location: location.name }
  })
  return {
    game: 'spyfall',
    phase: 'talk',
    locationId: location.id,
    locationName: location.name,
    spy,
    privateRoles,
    order: ids,
    startedAt: now(),
    duration: 6 * 60 * 1000,
    accusation: null,
    votes: {},
    winner: null
  }
}

function reduceSpyfall(state, action) {
  if (action.type === 'TIMEOUT' && state.phase !== 'done' && now() - state.startedAt >= state.duration) {
    state.winner = 'spy'
    state.phase = 'done'
    return state
  }
  if (action.type === 'ACCUSE' && state.phase === 'talk' && action.target && action.target !== action.playerId) {
    state.accusation = { by: action.playerId, target: action.target }
    state.votes = {}
    state.phase = 'accused'
  }
  if (action.type === 'VOTE_ACCUSE' && state.phase === 'accused' && action.playerId !== state.accusation.target && state.votes[action.playerId] == null) {
    state.votes[action.playerId] = Boolean(action.yes)
    const voters = state.order.filter((id) => id !== state.accusation.target)
    if (voters.every((id) => state.votes[id] != null)) {
      const yes = voters.filter((id) => state.votes[id]).length
      if (yes > voters.length / 2) {
        state.winner = state.accusation.target === state.spy ? 'players' : 'spy'
        state.phase = 'done'
      } else {
        state.phase = 'talk'
        state.accusation = null
        state.votes = {}
      }
    }
  }
  if (action.type === 'GUESS' && action.playerId === state.spy && state.phase === 'talk') {
    state.guess = action.location
    state.winner = matchesCanonical(action.location, state.locationName) ? 'spy' : 'players'
    state.phase = 'done'
  }
  return state
}

function startWavelength(ids) {
  return {
    game: 'wavelength',
    phase: 'clue',
    order: ids,
    psychic: ids[0],
    round: 1,
    maxRounds: 3,
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    ...nextSpectrum()
  }
}

function nextSpectrum() {
  const pair = pick(spectra.basic || spectra)
  return { left: pair[0], right: pair[1], target: Math.floor(Math.random() * 81) + 10, clue: '', guesses: {}, points: {} }
}

function wavePoints(guess, target) {
  const delta = Math.abs(guess - target)
  return delta <= 5 ? 4 : delta <= 12 ? 3 : delta <= 20 ? 2 : 0
}

function reduceWavelength(state, action) {
  if (action.type === 'CLUE' && action.playerId === state.psychic && state.phase === 'clue') {
    const clue = String(action.clue || '').trim()
    if (!clue) return state
    state.clue = clue
    state.phase = 'guess'
  }
  if (action.type === 'GUESS' && action.playerId !== state.psychic && state.phase === 'guess' && state.guesses[action.playerId] == null) {
    const value = Number(action.value)
    if (!Number.isFinite(value)) return state
    state.guesses[action.playerId] = Math.max(0, Math.min(100, value))
    const others = state.order.filter((id) => id !== state.psychic)
    if (others.every((id) => state.guesses[id] != null)) {
      state.points = {}
      let psychicScores = false
      others.forEach((id) => {
        const points = wavePoints(state.guesses[id], state.target)
        state.points[id] = points
        state.scores[id] += points
        if (points >= 3) psychicScores = true
      })
      if (psychicScores) state.scores[state.psychic] += 1
      state.phase = 'reveal'
    }
  }
  if (action.type === 'NEXT' && action.playerId === state.psychic && state.phase === 'reveal') {
    if (state.round >= state.maxRounds) {
      state.phase = 'done'
      return state
    }
    const index = state.order.indexOf(state.psychic)
    state.psychic = state.order[(index + 1) % state.order.length]
    Object.assign(state, nextSpectrum())
    state.round += 1
    state.phase = 'clue'
  }
  return state
}

function startTake5(ids) {
  const deck = shuffle(Array.from({ length: 104 }, (_, i) => i + 1))
  const hands = {}
  ids.forEach((id) => { hands[id] = deck.splice(0, 10).sort((a, b) => a - b) })
  const rows = [0, 1, 2, 3].map(() => [deck.pop()])
  return {
    game: 'take5',
    phase: 'play',
    order: ids,
    hands,
    rows,
    played: {},
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    bulls: Object.fromEntries(ids.map((id) => [id, 0])),
    round: 1
  }
}

function bull(card) {
  if (card === 55) return 7
  if (card % 11 === 0) return 5
  if (card % 10 === 0) return 3
  if (card % 5 === 0) return 2
  return 1
}

function reduceTake5(state, action) {
  if (action.type === 'PLAY' && state.phase === 'play' && !state.played[action.playerId] && state.hands[action.playerId]?.includes(Number(action.card))) {
    state.played[action.playerId] = Number(action.card)
    state.hands[action.playerId] = state.hands[action.playerId].filter((c) => c !== Number(action.card))
    if (Object.keys(state.played).length === state.order.length) resolveTake5(state)
  }
  if (action.type === 'TAKE_ROW' && state.phase === 'choose' && action.playerId === state.chooser) {
    takeRow(state, action.playerId, Number(action.row), state.pendingCard)
    const queued = state.queued || []
    state.chooser = null
    state.pendingCard = null
    state.queued = []
    state.phase = 'play'
    queued.forEach(([playerId, card]) => {
      state.played[playerId] = card
    })
    if (Object.keys(state.played).length) resolveTake5(state)
    if (state.phase === 'play' && state.hands[state.order[0]].length === 0) state.phase = 'done'
  }
  return state
}

function resolveTake5(state) {
  const plays = Object.entries(state.played).sort((a, b) => a[1] - b[1])
  state.played = {}
  for (const [playerId, card] of plays) {
    let best = -1
    let bestRow = -1
    state.rows.forEach((row, index) => {
      const last = row[row.length - 1]
      if (last < card && last > best) {
        best = last
        bestRow = index
      }
    })
    if (bestRow === -1) {
      state.phase = 'choose'
      state.chooser = playerId
      state.pendingCard = card
      state.queued = plays.slice(plays.findIndex((item) => item[0] === playerId) + 1)
      return
    }
    const row = state.rows[bestRow]
    if (row.length === 5) takeRow(state, playerId, bestRow, card)
    else row.push(card)
  }
  if (state.hands[state.order[0]].length === 0) state.phase = 'done'
}

function takeRow(state, playerId, rowIndex, card) {
  const row = state.rows[rowIndex]
  state.bulls[playerId] += row.reduce((sum, value) => sum + bull(value), 0)
  state.scores[playerId] = state.bulls[playerId]
  state.rows[rowIndex] = [card]
}

function startUno(ids) {
  const deck = shuffle(unoDeck())
  const hands = {}
  ids.forEach((id) => { hands[id] = deck.splice(0, 7) })
  let top = deck.pop()
  while (top.value === 'wild4') {
    deck.unshift(top)
    top = deck.pop()
  }
  return {
    game: 'uno',
    phase: 'play',
    order: ids,
    turn: 0,
    direction: 1,
    hands,
    deck,
    discard: [top],
    currentColor: top.color === 'wild' ? 'red' : top.color,
    winner: null,
    saidUno: {}
  }
}

function unoDeck() {
  const deck = []
  let id = 0
  COLORS.forEach((color) => {
    deck.push({ id: id++, color, value: 0 })
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: id++, color, value: n }, { id: id++, color, value: n })
    }
    ;['skip', 'reverse', 'draw2'].forEach((value) => {
      deck.push({ id: id++, color, value }, { id: id++, color, value })
    })
  })
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id++, color: 'wild', value: 'wild' })
    deck.push({ id: id++, color: 'wild', value: 'wild4' })
  }
  return deck
}

function reduceUno(state, action) {
  const current = state.order[state.turn]
  if (action.playerId !== current || state.phase !== 'play') return state
  if (action.type === 'PLAY') {
    const card = state.hands[action.playerId].find((item) => item.id === action.cardId)
    const top = state.discard[state.discard.length - 1]
    if (!card || !canPlay(card, top, state.currentColor)) return state
    state.hands[action.playerId] = state.hands[action.playerId].filter((item) => item.id !== card.id)
    state.discard.push(card)
    state.currentColor = card.color === 'wild' ? action.color : card.color
    if (state.hands[action.playerId].length === 0) {
      state.winner = action.playerId
      state.phase = 'done'
      return state
    }
    if (card.value === 'reverse') state.direction *= state.order.length === 2 ? 1 : -1
    advanceUno(state, card.value === 'skip' || (card.value === 'reverse' && state.order.length === 2) ? 2 : 1)
    if (card.value === 'draw2') drawUno(state, state.order[state.turn], 2)
    if (card.value === 'wild4') drawUno(state, state.order[state.turn], 4)
    if (card.value === 'draw2' || card.value === 'wild4') advanceUno(state, 1)
  }
  if (action.type === 'DRAW') {
    drawUno(state, action.playerId, 1)
    advanceUno(state, 1)
  }
  return state
}

function canPlay(card, top, color) {
  if (card.color === 'wild') return true
  return card.color === color || card.value === top.value
}

function drawUno(state, playerId, count) {
  for (let i = 0; i < count; i++) {
    if (!state.deck.length) state.deck = shuffle(state.discard.splice(0, state.discard.length - 1))
    if (state.deck.length) state.hands[playerId].push(state.deck.pop())
  }
}

function advanceUno(state, steps) {
  state.turn = (state.turn + state.direction * steps + state.order.length * 8) % state.order.length
}

function startCah(ids) {
  const deck = shuffle(cah.white)
  const hands = {}
  ids.forEach((id) => { hands[id] = deck.splice(0, 7) })
  return {
    game: 'cah',
    phase: 'play',
    order: ids,
    judge: ids[0],
    black: pick(cah.black),
    hands,
    deck,
    played: {},
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    round: 1,
    maxRounds: Math.min(5, ids.length),
    winnerCard: null
  }
}

function reduceCah(state, action) {
  if (action.type === 'PLAY' && state.phase === 'play' && action.playerId !== state.judge && !state.played[action.playerId]) {
    if (state.hands[action.playerId]?.includes(action.card)) {
      state.played[action.playerId] = action.card
      state.hands[action.playerId] = state.hands[action.playerId].filter((card) => card !== action.card)
    }
    if (Object.keys(state.played).length === state.order.length - 1) state.phase = 'judge'
  }
  if (action.type === 'PICK' && state.phase === 'judge' && action.playerId === state.judge) {
    const owner = Object.entries(state.played).find(([, card]) => card === action.card)?.[0]
    if (owner) state.scores[owner] += 1
    state.winnerCard = action.card
    state.phase = 'reveal'
  }
  if (action.type === 'NEXT' && action.playerId === state.judge && state.phase === 'reveal') {
    if (state.round >= state.maxRounds) {
      state.phase = 'done'
      return state
    }
    Object.keys(state.played).forEach((id) => {
      if (state.deck.length) state.hands[id].push(state.deck.pop())
    })
    const index = state.order.indexOf(state.judge)
    state.judge = state.order[(index + 1) % state.order.length]
    state.played = {}
    state.black = pick(cah.black)
    state.winnerCard = null
    state.round += 1
    state.phase = 'play'
  }
  return state
}

function startSkribbl(ids) {
  return {
    game: 'skribbl',
    phase: 'draw',
    order: ids,
    drawerIndex: 0,
    word: pick(skribbl.single),
    guesses: {},
    strokes: [],
    startedAt: now(),
    duration: 45000,
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    revealed: false
  }
}

function reduceSkribbl(state, action) {
  const drawer = state.order[state.drawerIndex]
  if (action.type === 'STROKE' && action.playerId === drawer && state.phase === 'draw') {
    state.strokes.push(action.stroke)
    if (state.strokes.length > 80) state.strokes.shift()
  }
  if (action.type === 'UNDO' && action.playerId === drawer && state.phase === 'draw' && state.strokes.length) {
    state.strokes.pop()
  }
  if (action.type === 'GUESS' && action.playerId !== drawer && state.phase === 'draw') {
    if (matchesCanonical(action.text, state.word) && !state.guesses[action.playerId]) {
      const elapsed = now() - state.startedAt
      const points = Math.max(1, 5 - Math.floor(elapsed / 10000))
      state.guesses[action.playerId] = points
      state.scores[action.playerId] += points
      state.scores[drawer] += 1
    }
  }
  if (action.type === 'NEXT' && action.playerId === drawer) nextSkribbl(state)
  if (state.phase === 'draw' && now() - state.startedAt > state.duration) nextSkribbl(state)
  return state
}

function nextSkribbl(state) {
  state.revealed = true
  if (state.drawerIndex >= state.order.length - 1) {
    state.phase = 'done'
    return
  }
  state.drawerIndex += 1
  state.word = pick(skribbl.single)
  state.guesses = {}
  state.strokes = []
  state.startedAt = now()
  state.phase = 'draw'
  state.revealed = false
}

function startDrawphone(ids) {
  const prompts = shuffle(skribbl.single).slice(0, ids.length)
  const books = {}
  ids.forEach((id, index) => {
    books[id] = [{ kind: 'prompt', by: id, text: prompts[index] }]
  })
  return {
    game: 'drawphone',
    phase: 'draw',
    order: ids,
    books,
    step: 0,
    maxSteps: Math.min(4, ids.length),
    inbox: {}
  }
}

function reduceDrawphone(state, action) {
  const index = state.order.indexOf(action.playerId)
  const source = state.order[(index - state.step + state.order.length) % state.order.length]
  if (action.type === 'SUBMIT' && !state.inbox[action.playerId]) {
    state.inbox[action.playerId] = { kind: state.phase, by: action.playerId, text: action.text, drawing: action.drawing }
    if (Object.keys(state.inbox).length === state.order.length) {
      Object.entries(state.inbox).forEach(([playerId, entry]) => {
        const playerIndex = state.order.indexOf(playerId)
        const bookOwner = state.order[(playerIndex - state.step + state.order.length) % state.order.length]
        state.books[bookOwner].push(entry)
      })
      state.inbox = {}
      state.step += 1
      if (state.step >= state.maxSteps) state.phase = 'done'
      else state.phase = state.phase === 'draw' ? 'guess' : 'draw'
    }
  }
  state._source = source
  return state
}

function startJustOne(ids) {
  const words = shuffle(justWords).slice(0, 5)
  return {
    game: 'justone',
    phase: 'clue',
    order: ids,
    guesserIndex: 0,
    words,
    wordIndex: 0,
    clues: {},
    score: 0,
    target: 5
  }
}

function reduceJustOne(state, action) {
  const guesser = state.order[state.guesserIndex]
  if (action.type === 'CLUE' && action.playerId !== guesser && state.phase === 'clue' && !state.clues[action.playerId]) {
    const clue = normalizeAnswer(action.clue)
    if (clue && !matchesCanonical(action.clue, state.words[state.wordIndex])) state.clues[action.playerId] = action.clue.trim()
    if (Object.keys(state.clues).length === state.order.length - 1) state.phase = 'guess'
  }
  if (action.type === 'GUESS' && action.playerId === guesser && state.phase === 'guess') {
    const valid = visibleClues(state)
    if (matchesCanonical(action.guess, state.words[state.wordIndex])) state.score += 1
    state.last = { word: state.words[state.wordIndex], guess: action.guess, clues: valid }
    state.phase = 'reveal'
  }
  if (action.type === 'NEXT' && state.phase === 'reveal') {
    if (state.wordIndex >= state.words.length - 1 || state.score >= state.target) {
      state.phase = 'done'
      return state
    }
    state.wordIndex += 1
    state.guesserIndex = (state.guesserIndex + 1) % state.order.length
    state.clues = {}
    state.phase = 'clue'
  }
  return state
}

export function visibleClues(state) {
  const counts = {}
  Object.values(state.clues).forEach((clue) => {
    const key = normalizeAnswer(clue)
    counts[key] = (counts[key] || 0) + 1
  })
  return Object.values(state.clues).filter((clue) => counts[normalizeAnswer(clue)] === 1)
}

function startCodenames(ids) {
  const words = shuffle(codeWords).slice(0, 25)
  const types = shuffle([
    ...Array(9).fill('red'),
    ...Array(8).fill('blue'),
    ...Array(7).fill('neutral'),
    'assassin'
  ])
  const board = words.map((word, index) => ({ word, type: types[index], revealed: false }))
  const red = ids.filter((_, index) => index % 2 === 0)
  const blue = ids.filter((_, index) => index % 2 === 1)
  return {
    game: 'codenames',
    phase: 'clue',
    order: ids,
    teams: { red, blue },
    spymasters: { red: red[0], blue: blue[0] },
    board,
    turn: 'red',
    clue: null,
    guessesLeft: 0,
    score: { red: 9, blue: 8 }
  }
}

function reduceCodenames(state, action) {
  const master = state.spymasters[state.turn]
  if (action.type === 'CLUE' && state.phase === 'clue' && action.playerId === master) {
    const word = String(action.word || '').trim()
    const count = Number(action.count)
    if (!word || !Number.isFinite(count) || count < 1) return state
    state.clue = { word, count }
    state.guessesLeft = count + 1
    state.phase = 'guess'
  }
  if (action.type === 'GUESS' && state.phase === 'guess' && canGuessCodenames(state, action.playerId)) {
    const card = state.board[action.index]
    if (!card || card.revealed) return state
    card.revealed = true
    if (card.type === 'assassin') {
      state.winner = state.turn === 'red' ? 'blue' : 'red'
      state.phase = 'done'
      return state
    }
    if (card.type === 'red' || card.type === 'blue') state.score[card.type] -= 1
    if (state.score.red === 0 || state.score.blue === 0) {
      state.winner = state.score.red === 0 ? 'red' : 'blue'
      state.phase = 'done'
      return state
    }
    state.guessesLeft -= 1
    if (card.type !== state.turn || state.guessesLeft <= 0) endCodenamesTurn(state)
  }
  if (action.type === 'PASS' && state.phase === 'guess' && state.teams[state.turn].includes(action.playerId)) endCodenamesTurn(state)
  return state
}

function canGuessCodenames(state, playerId) {
  const team = state.teams[state.turn] || []
  if (!team.includes(playerId)) return false
  if (playerId !== state.spymasters[state.turn]) return true
  return team.length === 1
}

function endCodenamesTurn(state) {
  state.turn = state.turn === 'red' ? 'blue' : 'red'
  state.phase = 'clue'
  state.clue = null
  state.guessesLeft = 0
}

function startHerd(ids) {
  return {
    game: 'herd',
    phase: 'answer',
    order: ids,
    questions: shuffle(herdQuestions).slice(0, 5),
    index: 0,
    answers: {},
    cows: Object.fromEntries(ids.map((id) => [id, 0])),
    target: 3,
    last: null
  }
}

function reduceHerd(state, action) {
  if (action.type === 'ANSWER' && state.phase === 'answer' && !state.answers[action.playerId]) {
    const text = String(action.text || '').trim()
    if (!text) return state
    state.answers[action.playerId] = text
    if (Object.keys(state.answers).length === state.order.length) scoreHerd(state)
  }
  if (action.type === 'NEXT' && state.phase === 'reveal') {
    if (Math.max(...Object.values(state.cows)) >= state.target || state.index >= state.questions.length - 1) {
      state.phase = 'done'
      return state
    }
    state.index += 1
    state.answers = {}
    state.phase = 'answer'
  }
  return state
}

function scoreHerd(state) {
  const groups = {}
  Object.entries(state.answers).forEach(([id, answer]) => {
    const key = normalizeAnswer(answer)
    groups[key] = groups[key] || []
    groups[key].push(id)
  })
  const biggest = Math.max(...Object.values(groups).map((group) => group.length))
  const winners = Object.values(groups).filter((group) => group.length === biggest && group.length > 1).flat()
  state.order.forEach((id) => { if (!winners.includes(id)) state.cows[id] += 1 })
  state.last = { question: state.questions[state.index], answers: { ...state.answers }, winners }
  state.phase = 'reveal'
}

export function cardStyle(id) {
  return palette(id)
}

export function locationNames() {
  return locations.map((location) => location.name)
}

export function maskWord(word, guesses) {
  return word.split('').map((char, index) => (index === 0 || guesses ? char : '_')).join(' ')
}
