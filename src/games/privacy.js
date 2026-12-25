import { visibleClues } from './engine.js'

function clone(value) {
  return structuredClone(value)
}

export function splitState(state, viewerHint) {
  if (!state) return { publicState: null, privates: {}, secret: null }
  const full = clone(state)
  const privates = {}
  const players = full.order || []
  players.forEach((id) => {
    privates[id] = privateSlice(full, id)
  })
  return {
    publicState: publicSlice(full),
    privates,
    secret: full,
    viewerHint
  }
}

export function mergeView(publicState, privateSlice, playerId) {
  if (!publicState) return null
  const view = clone(publicState)
  if (!privateSlice) return view
  if (view.game === 'dixit' || view.game === 'take5' || view.game === 'uno' || view.game === 'cah') {
    view.hands = { [playerId]: privateSlice.hand || [] }
  }
  if (view.game === 'dixit' && privateSlice.card != null) view.myCard = privateSlice.card
  if (view.game === 'spyfall') {
    view.privateRoles = { [playerId]: privateSlice.role }
  }
  if (view.game === 'skribbl' && privateSlice.word) view.word = privateSlice.word
  if (view.game === 'justone' && privateSlice.word) view.words = view.words || []
  if (view.game === 'justone' && privateSlice.word) {
    view.secretWord = privateSlice.word
  }
  if (view.game === 'codenames' && privateSlice.board) view.board = privateSlice.board
  if (view.game === 'drawphone' && privateSlice.prompt) view.prompt = privateSlice.prompt
  if (view.game === 'wavelength' && privateSlice.target != null) view.target = privateSlice.target
  return view
}

function privateSlice(state, playerId) {
  if (state.game === 'dixit') return { hand: state.hands[playerId] || [], card: state.played?.[playerId] || null }
  if (state.game === 'take5') return { hand: state.hands[playerId] || [] }
  if (state.game === 'uno') return { hand: state.hands[playerId] || [] }
  if (state.game === 'cah') return { hand: state.hands[playerId] || [] }
  if (state.game === 'spyfall') return { role: state.privateRoles[playerId] }
  if (state.game === 'skribbl') {
    const drawer = state.order[state.drawerIndex]
    return playerId === drawer ? { word: state.word } : { word: null }
  }
  if (state.game === 'justone') {
    const guesser = state.order[state.guesserIndex]
    return playerId === guesser ? { word: null } : { word: state.words[state.wordIndex] }
  }
  if (state.game === 'codenames') {
    const master = Object.values(state.spymasters).includes(playerId)
    return {
      board: state.board.map((card) => ({
        word: card.word,
        revealed: card.revealed,
        type: master || card.revealed || state.phase === 'done' ? card.type : null
      }))
    }
  }
  if (state.game === 'drawphone') {
    const index = state.order.indexOf(playerId)
    const source = state.order[(index - state.step + state.order.length) % state.order.length]
    const book = state.books[source] || []
    return { prompt: book.at(-1) || null }
  }
  if (state.game === 'wavelength') {
    return playerId === state.psychic || state.phase === 'reveal' || state.phase === 'done'
      ? { target: state.target }
      : { target: null }
  }
  return {}
}

function publicSlice(state) {
  const pub = clone(state)
  if (pub.hands) {
    pub.handCounts = Object.fromEntries(Object.entries(pub.hands).map(([id, hand]) => [id, hand.length]))
    delete pub.hands
  }
  delete pub.deck
  delete pub.privateRoles
  if (pub.game === 'spyfall' && pub.phase !== 'done') {
    delete pub.spy
    delete pub.locationId
    delete pub.locationName
  }
  if (pub.game === 'wavelength' && pub.phase !== 'reveal' && pub.phase !== 'done') delete pub.target
  if (pub.game === 'skribbl' && pub.phase !== 'done') delete pub.word
  if (pub.game === 'justone') {
    pub.wordCount = pub.words?.length || 0
    delete pub.words
    if (pub.phase === 'guess' || pub.phase === 'reveal') pub.visible = visibleClues(state)
    delete pub.clues
  }
  if (pub.game === 'codenames') {
    pub.board = pub.board.map((card) => ({
      word: card.word,
      revealed: card.revealed,
      type: card.revealed || pub.phase === 'done' ? card.type : null
    }))
  }
  if (pub.game === 'drawphone' && pub.phase !== 'done') {
    delete pub.books
  }
  if (pub.game === 'dixit' && (pub.phase === 'clue' || pub.phase === 'play')) {
    pub.playedIds = Object.keys(pub.played || {})
    pub.tableCount = pub.playedIds.length
    delete pub.played
  }
  if (pub.game === 'dixit' && pub.phase === 'vote') {
    pub.table = Object.values(pub.played)
    delete pub.played
  }
  if (pub.game === 'cah' && pub.phase === 'play') {
    pub.playedIds = Object.keys(pub.played || {})
    delete pub.played
  }
  if (pub.game === 'cah' && pub.phase === 'judge') {
    pub.table = Object.values(pub.played)
    delete pub.played
  }
  if (pub.game === 'take5' && pub.phase === 'play') {
    pub.playedIds = Object.keys(pub.played || {})
    delete pub.played
  }
  if (pub.game === 'wavelength' && pub.phase === 'guess') {
    pub.locked = Object.keys(pub.guesses || {})
    delete pub.guesses
  }
  if (pub.game === 'spyfall' && pub.phase === 'accused') {
    pub.votedIds = Object.keys(pub.votes || {})
    delete pub.votes
  }
  if (pub.game === 'herd' && pub.phase === 'answer') {
    pub.answeredIds = Object.keys(pub.answers || {})
    delete pub.answers
  }
  if (pub.game === 'justone' && pub.phase === 'clue') {
    pub.cluedIds = Object.keys(state.clues || {})
  }
  return pub
}
