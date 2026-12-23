import { gamesForCount, GAMES, rulesFor } from './catalog.js'
import { localBackend } from './net/local.js'
import { firebaseBackend } from './net/firebase.js'
import { supabaseBackend } from './net/supabase.js'
import { startGame, reduceGame, visibleClues, locationNames } from './games/engine.js'
import { splitState, mergeView } from './games/privacy.js'
import { roomCode, uid, playerList, escapeHtml, now } from './util.js'
import firebaseConfig from './firebase-config.js'
import supabaseConfig from './supabase-config.js'

const app = document.querySelector('#app')
const backend = supabaseConfig
  ? supabaseBackend(supabaseConfig)
  : firebaseConfig
    ? firebaseBackend(firebaseConfig)
    : localBackend()

let me = { id: null, name: localStorage.getItem('party-name') || '' }
let room = null
let mine = null
let secret = null
let screen = 'home'
let stops = []
let applying = false
let askedJoin = ''
let heartbeat = null
let bootError = ''
let homeError = ''
let pendingIntents = []
let lastRoomKey = ''
let lastMineKey = ''
let lastScreen = ''
let timeoutSent = false
let intentsDirty = false
let seenIntents = new Set()

boot()

async function boot() {
  render(true)
  setInterval(tickTimer, 1000)
  try {
    me.id = await backend.signIn()
    const code = roomFromLocation()
    if (code) {
      screen = 'room'
      enterRoom(code)
    }
    render(true)
  } catch (error) {
    bootError = error?.message || 'The page could not sign in.'
    render(true)
  }
}

function roomFromLocation() {
  const hash = location.hash.replace('#room-', '')
  if (hash) return hash.toUpperCase()
  const params = new URLSearchParams(location.search)
  const path = params.get('p') || ''
  const match = path.match(/room-([A-Z0-9]+)/i)
  return match ? match[1].toUpperCase() : ''
}

function clearWatch() {
  stops.forEach((stop) => stop?.())
  stops = []
  clearInterval(heartbeat)
  pendingIntents = []
  timeoutSent = false
  intentsDirty = false
  seenIntents = new Set()
}

function roomFingerprint(next) {
  if (!next) return ''
  const players = {}
  Object.entries(next.players || {}).forEach(([id, player]) => {
    players[id] = { id: player.id, name: player.name, joinedAt: player.joinedAt }
  })
  return JSON.stringify({
    id: next.id,
    hostId: next.hostId,
    gameId: next.gameId,
    statePublic: next.statePublic,
    players
  })
}

function enterRoom(code) {
  clearWatch()
  stops.push(backend.watchRoom(code, (next) => {
    const key = roomFingerprint(next)
    const changed = key !== lastRoomKey
    room = next
    maybeClaimHost()
    maybeJoin()
    if (changed) render()
  }))
  stops.push(backend.watchPrivate(code, me.id, (next) => {
    const key = JSON.stringify(next)
    const changed = key !== lastMineKey
    mine = next
    if (changed) render()
  }))
  heartbeat = setInterval(touch, 8000)
}

async function maybeJoin() {
  if (!room || room.players?.[me.id] || !me.name) return
  if (Object.keys(room.players || {}).length >= 10) return
  if (room.hostId === me.id) {
    room.players[me.id] = { id: me.id, name: me.name, joinedAt: Date.now(), lastSeen: Date.now() }
    await backend.writeRoom(room)
    return
  }
  if (askedJoin === room.id) return
  askedJoin = room.id
  await backend.addIntent(room.id, {
    id: uid(),
    playerId: me.id,
    action: { type: 'JOIN', name: me.name },
    at: Date.now()
  })
}

async function maybeClaimHost() {
  if (!room || room.hostId === me.id) {
    if (room?.hostId === me.id) watchHost(room.id)
    return
  }
  if (Date.now() - (room.hostSeenAt || 0) < 20000) return
  const nextHost = playerList(room)[0]
  if (!nextHost || nextHost.id !== me.id) return
  room.hostId = me.id
  room.hostSeenAt = Date.now()
  await backend.writeRoom(room)
}

let hostWatching = ''
function watchHost(roomId) {
  if (hostWatching === roomId) return
  hostWatching = roomId
  stops.push(backend.watchSecret(roomId, (next) => {
    secret = next
    applyIntents(pendingIntents)
  }))
  stops.push(backend.watchIntents(roomId, (intents) => {
    pendingIntents = intents
    applyIntents(intents)
  }))
}

async function touch() {
  if (!room?.players?.[me.id]) return
  room.players[me.id].lastSeen = Date.now()
  if (room.hostId === me.id) room.hostSeenAt = Date.now()
  await backend.touchRoom(room)
}

async function applyIntents(intents) {
  if (room?.hostId !== me.id) return
  if (applying) {
    intentsDirty = true
    return
  }
  applying = true
  try {
    let state = secret?.state || null
    let changedPlayers = false
    let changedGame = false
    for (const intent of intents) {
      if (seenIntents.has(intent.id)) continue
      if (intent.action?.type === 'JOIN') {
        if (!room.players[intent.playerId] && Object.keys(room.players).length < 10) {
          room.players[intent.playerId] = {
            id: intent.playerId,
            name: intent.action.name || 'Player',
            joinedAt: Date.now(),
            lastSeen: Date.now()
          }
          changedPlayers = true
        }
        seenIntents.add(intent.id)
        await backend.deleteIntent(room.id, intent.id)
      } else if (!room.gameId) {
        seenIntents.add(intent.id)
        await backend.deleteIntent(room.id, intent.id)
      } else if (state) {
        state = reduceGame(state, { ...intent.action, playerId: intent.playerId })
        changedGame = true
        seenIntents.add(intent.id)
        await backend.deleteIntent(room.id, intent.id)
      }
    }
    if (changedPlayers) await backend.writeRoom(room)
    if (state && changedGame) await publishState(state)
  } finally {
    applying = false
    if (intentsDirty) {
      intentsDirty = false
      applyIntents(pendingIntents)
    }
  }
}

async function publishState(state) {
  const split = splitState(state)
  secret = { state }
  room.gameId = state?.game || null
  room.statePublic = split.publicState
  room.updatedAt = Date.now()
  await backend.writeSecret(room.id, secret)
  await Promise.all(Object.entries(split.privates).map(([id, data]) => backend.writePrivate(room.id, id, data)))
  await backend.writeRoom(room)
}

function viewState() {
  if (!room?.statePublic) return null
  return mergeView(room.statePublic, mine, me.id)
}

function captureInputs() {
  const values = {}
  app.querySelectorAll('input, textarea, select').forEach((el) => {
    if (!el.id) return
    values[el.id] = el.type === 'checkbox' ? el.checked : el.value
  })
  const active = document.activeElement
  return {
    values,
    focusId: active && app.contains(active) ? active.id : '',
    start: active?.selectionStart,
    end: active?.selectionEnd
  }
}

function restoreInputs(saved) {
  Object.entries(saved.values).forEach(([id, value]) => {
    const el = document.getElementById(id)
    if (!el) return
    if (el.type === 'checkbox') el.checked = value
    else el.value = value
  })
  if (!saved.focusId) return
  const focus = document.getElementById(saved.focusId)
  if (!focus) return
  focus.focus()
  if (typeof saved.start === 'number' && focus.setSelectionRange) {
    try { focus.setSelectionRange(saved.start, saved.end) } catch { /* number inputs */ }
  }
}

function render(force = false) {
  const roomKey = roomFingerprint(room)
  const mineKey = JSON.stringify(mine)
  if (!force && screen === lastScreen && roomKey === lastRoomKey && mineKey === lastMineKey) return
  const saved = captureInputs()
  if (screen === 'home') app.innerHTML = homeHtml()
  else if (!room) app.innerHTML = '<div class="panel">Looking for that room… If it does not appear, check the code and your name.</div>' + footer()
  else if (!room.gameId) app.innerHTML = lobbyHtml()
  else app.innerHTML = gameHtml()
  restoreInputs(saved)
  bind()
  syncGuessReadout()
  lastRoomKey = roomKey
  lastMineKey = mineKey
  lastScreen = screen
}

function tickTimer() {
  const state = room?.statePublic
  if (state?.game !== 'spyfall' || state.phase === 'done') return
  const left = Math.max(0, Math.ceil((state.duration - (now() - state.startedAt)) / 1000))
  const timer = document.querySelector('.timer')
  if (timer) timer.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  if (left <= 0 && room.hostId === me.id && !timeoutSent) {
    timeoutSent = true
    act({ type: 'TIMEOUT' })
  }
}

function homeHtml() {
  return `
    <h1>Phone party</h1>
    <p>Open the same room on 3–10 phones. Pick a short game once everyone is in.</p>
    ${bootError ? `<div class="error">${escapeHtml(bootError)}</div>` : ''}
    ${homeError ? `<div class="error">${escapeHtml(homeError)}</div>` : ''}
    <div class="panel stack">
      <label>Your name<input id="name" value="${escapeHtml(me.name)}" maxlength="18" /></label>
      <label>Room password<input id="password" type="password" autocomplete="off" /></label>
      <button id="create" ${me.id ? '' : 'disabled'}>Create a room</button>
      <label>Room code<input id="code" maxlength="4" placeholder="ABCD" /></label>
      <button id="join" class="secondary" ${me.id ? '' : 'disabled'}>Join</button>
      <p class="muted">${me.id ? (backend.kind === 'local' ? 'Local rooms work across tabs on this device until live config is added.' : 'Live rooms sync across phones.') : 'Connecting…'}</p>
    </div>
    ${footer()}
  `
}

function lobbyHtml() {
  const players = playerList(room)
  const games = gamesForCount(players.length)
  const host = room.hostId === me.id
  const invite = `${location.origin}${location.pathname}#room-${room.id}`
  return `
    <h1>Room ${room.id}</h1>
    <p>Share this code or <a href="${invite}">invite link</a>. ${players.length} here. The host starts when the count fits a game.</p>
    <div class="players">${players.map((p) => `<span>${escapeHtml(p.name)}${p.id === room.hostId ? ' · host' : ''}</span>`).join('')}</div>
    <div class="game-grid" style="margin-top:12px">
      ${games.map((game) => `<div class="panel game-card"><strong>${game.name}</strong><small>${game.min}–${game.max} · ${game.blurb}</small><p class="rules">${escapeHtml(game.rules)}</p><button data-game="${game.id}" ${host && players.length >= 3 ? '' : 'disabled'}>Start ${escapeHtml(game.name)}</button></div>`).join('') || '<p>Need 3–10 people for a game.</p>'}
    </div>
    <p class="muted">Hidden right now: ${GAMES.filter((game) => !games.includes(game)).map((game) => `${game.name} (${game.min}–${game.max})`).join(', ') || 'none'}.</p>
    ${footer()}
  `
}

function gameHtml() {
  const state = viewState()
  if (!state) return '<div class="panel">Loading the table…</div>' + footer()
  const players = playerList(room)
  const name = (id) => players.find((p) => p.id === id)?.name || 'Player'
  return `<button id="leave" class="secondary">Back to lobby</button><div class="stack" style="margin-top:12px"><p class="rules">${escapeHtml(rulesFor(state.game))}</p>${renderState(state, name)}</div>${footer()}`
}

function renderState(state, name) {
  if (state.game === 'dixit') return dixitView(state, name)
  if (state.game === 'spyfall') return spyView(state, name)
  if (state.game === 'wavelength') return waveView(state, name)
  if (state.game === 'take5') return takeView(state, name)
  if (state.game === 'uno') return unoView(state, name)
  if (state.game === 'cah') return cahView(state, name)
  if (state.game === 'skribbl') return drawView(state, name)
  if (state.game === 'drawphone') return phoneView(state, name)
  if (state.game === 'justone') return justView(state, name)
  if (state.game === 'codenames') return codeView(state, name)
  if (state.game === 'herd') return herdView(state, name)
  return '<p>Unknown game.</p>'
}

function waitingFor(ids, name) {
  if (!ids.length) return ''
  return `<p class="muted">Waiting for ${ids.map((id) => escapeHtml(name(id))).join(', ')}.</p>`
}

function dixitView(state, name) {
  const hand = state.hands?.[me.id] || []
  const table = state.phase === 'vote' ? state.table || [] : []
  const playedIds = state.playedIds || Object.keys(state.played || {})
  const voted = state.votes || {}
  const others = state.order.filter((id) => id !== state.storyteller)
  return `
    <h2>Picture clues · round ${state.round}/3</h2>
    <p>Storyteller: ${escapeHtml(name(state.storyteller))}. ${state.clue ? `Clue: <strong>${escapeHtml(state.clue)}</strong>` : 'Waiting for a clue.'}</p>
    ${scoreLine(state.scores, name)}
    ${state.phase === 'clue' && me.id === state.storyteller ? `<input id="clue" placeholder="Clue" /><div class="hand">${hand.map((id) => cardButton(id)).join('')}</div>` : ''}
    ${state.phase === 'clue' && me.id !== state.storyteller ? waitingFor([state.storyteller], name) : ''}
    ${state.phase === 'play' && me.id !== state.storyteller && !playedIds.includes(me.id) ? `<div class="hand">${hand.map((id) => cardButton(id)).join('')}</div>` : ''}
    ${state.phase === 'play' ? waitingFor(others.filter((id) => !playedIds.includes(id)), name) : ''}
    ${state.phase === 'vote' ? `<div class="hand">${table.map((id) => me.id !== state.storyteller && voted[me.id] == null && id !== state.myCard ? cardButton(id, 'vote') : cardFace(id)).join('')}</div>` : ''}
    ${state.phase === 'vote' ? waitingFor(others.filter((id) => voted[id] == null), name) : ''}
    ${state.phase === 'scored' ? `<div class="hand">${Object.entries(state.reveal || {}).map(([owner, id]) => `<div>${cardFace(id)}<small>${escapeHtml(name(owner))}</small></div>`).join('')}</div>${me.id === state.storyteller ? '<button id="next">Next round</button>' : waitingFor([state.storyteller], name)}` : ''}
    ${state.phase === 'done' ? '<div class="banner">Short game over.</div>' : ''}
  `
}

function spyView(state, name) {
  const mineRole = state.privateRoles?.[me.id] || {}
  const left = Math.max(0, Math.ceil((state.duration - (now() - state.startedAt)) / 1000))
  const accused = state.accusation?.target
  const votedIds = state.votedIds || Object.keys(state.votes || {})
  const voters = state.order.filter((id) => id !== accused)
  return `
    <h2>Spyfall</h2>
    <div class="timer">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</div>
    <div class="panel secret">${mineRole.spy ? 'You are the spy.' : `${escapeHtml(mineRole.location || '')} · ${escapeHtml(mineRole.role || '')}`}</div>
    <div class="panel"><strong>Locations</strong><div class="locations">${locationNames().map((item) => `<div>${escapeHtml(item)}</div>`).join('')}</div></div>
    ${state.phase === 'talk' ? `<div class="row">${state.order.filter((id) => id !== me.id).map((id) => `<button data-accuse="${id}" class="secondary">${escapeHtml(name(id))}</button>`).join('')}</div>${mineRole.spy ? `<select id="guess-loc">${locationNames().map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join('')}</select><button id="guess-loc-btn">Guess location</button>` : ''}` : ''}
    ${state.phase === 'accused' ? `<div class="banner">${escapeHtml(name(state.accusation.by))} accuses ${escapeHtml(name(state.accusation.target))}.</div>${me.id !== accused && !votedIds.includes(me.id) ? '<div class="row"><button id="yes">Yes</button><button id="no" class="secondary">No</button></div>' : ''}${waitingFor(voters.filter((id) => !votedIds.includes(id)), name)}` : ''}
    ${state.phase === 'done' ? `<div class="banner">${state.winner === 'spy' ? 'The spy wins.' : 'The table wins.'} Location: ${escapeHtml(state.locationName || '')}. Spy: ${escapeHtml(name(state.spy))}.</div>` : ''}
  `
}

function waveScale(state, guessValue) {
  const mark = state.target != null ? `<div class="wave-mark" style="left:${Number(state.target)}%" title="Target ${Number(state.target)}"></div>` : ''
  const guess = guessValue != null ? `<div class="wave-guess" id="guess-mark" style="left:${Number(guessValue)}%"></div>` : ''
  return `
    <div class="panel wave-scale">
      <div class="wave-words"><span>0 · ${escapeHtml(state.left)}</span><span>${escapeHtml(state.right)} · 100</span></div>
      <div class="wave-track">${mark}${guess}</div>
      <div class="wave-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      ${state.target != null ? `<p class="muted">Mark: ${state.target}</p>` : '<p class="muted">The mark is hidden.</p>'}
    </div>
  `
}

function waveView(state, name) {
  const locked = state.locked || Object.keys(state.guesses || {})
  const others = state.order.filter((id) => id !== state.psychic)
  const guessing = state.phase === 'guess' && me.id !== state.psychic && !locked.includes(me.id)
  return `
    <h2>Wavelength · round ${state.round}/3</h2>
    ${scoreLine(state.scores, name)}
    ${waveScale(state, guessing ? 50 : null)}
    ${state.phase === 'clue' && me.id === state.psychic ? `<input id="clue" placeholder="Clue" /><button id="send-clue">Give clue</button>` : ''}
    ${state.phase === 'clue' && me.id !== state.psychic ? waitingFor([state.psychic], name) : ''}
    ${state.phase === 'guess' ? `<p>Clue: <strong>${escapeHtml(state.clue)}</strong></p>` : ''}
    ${guessing ? `<p>Guess: <strong id="guess-value">50</strong> out of 100</p><input id="guess" type="range" min="0" max="100" value="50" /><button id="send-guess">Lock guess</button>` : ''}
    ${state.phase === 'guess' ? waitingFor(others.filter((id) => !locked.includes(id)), name) : ''}
    ${state.phase === 'reveal' ? `<div class="banner">Target ${state.target}. ${others.map((id) => `${escapeHtml(name(id))} guessed ${state.guesses?.[id]} (${state.points?.[id] ?? 0})`).join('. ')}.</div>${me.id === state.psychic ? '<button id="next">Next</button>' : waitingFor([state.psychic], name)}` : ''}
    ${state.phase === 'done' ? '<div class="banner">Three short rounds done.</div>' : ''}
    ${state.phase === 'guess' && locked.includes(me.id) ? '<p class="muted">Your guess is locked.</p>' : ''}
  `
}

function takeView(state, name) {
  const hand = state.hands?.[me.id] || []
  const playedIds = state.playedIds || Object.keys(state.played || {})
  return `
    <h2>Take 5 · one round</h2>
    <p>${state.order.map((id) => `${escapeHtml(name(id))}: ${state.bulls[id]} bulls`).join(' · ')}</p>
    ${state.rows.map((row, index) => `<div>Row ${index + 1}: ${row.join(', ')}</div>`).join('')}
    ${state.phase === 'play' && !playedIds.includes(me.id) ? `<div class="row">${hand.map((card) => `<button data-card="${card}">${card}</button>`).join('')}</div>` : ''}
    ${state.phase === 'play' ? waitingFor(state.order.filter((id) => !playedIds.includes(id)), name) : ''}
    ${state.phase === 'choose' && me.id === state.chooser ? `<p>No row fits ${state.pendingCard}. Take a row.</p><div class="row">${state.rows.map((_, index) => `<button data-row="${index}">Row ${index + 1}</button>`).join('')}</div>` : ''}
    ${state.phase === 'choose' && me.id !== state.chooser ? waitingFor([state.chooser], name) : ''}
    ${state.phase === 'done' ? '<div class="banner">Lowest bulls wins the short round.</div>' : ''}
  `
}

function unoCard(card, tag = 'div') {
  const bg = card.color === 'wild' ? '#222' : card.color
  const label = card.value === 'wild4' ? '+4' : card.value === 'draw2' ? '+2' : card.value
  if (tag === 'button') return `<button class="uno" style="background:${bg}" data-card="${card.id}">${label}</button>`
  return `<div class="uno top-card" style="background:${bg}">${label}</div>`
}

function unoView(state, name) {
  const hand = state.hands?.[me.id] || []
  const top = state.discard[state.discard.length - 1]
  const turn = state.order[state.turn]
  return `
    <h2>Color shed</h2>
    <p>Turn: ${escapeHtml(name(turn))}. Color: ${state.currentColor}.</p>
    <div class="top-wrap">${unoCard(top)}</div>
    ${me.id === turn && state.phase === 'play' ? `<div class="row">${hand.map((card) => unoCard(card, 'button')).join('')}</div><button id="draw" class="secondary">Draw</button>` : waitingFor(state.phase === 'play' ? [turn] : [], name)}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(name(state.winner))} is out.</div>` : ''}
  `
}

function cahView(state, name) {
  const hand = state.hands?.[me.id] || []
  const playedIds = state.playedIds || Object.keys(state.played || {})
  const others = state.order.filter((id) => id !== state.judge)
  return `
    <h2>Cards against · round ${state.round}/${state.maxRounds}</h2>
    <div class="panel"><strong>${escapeHtml(state.black.text)}</strong><br>Judge: ${escapeHtml(name(state.judge))}</div>
    ${scoreLine(state.scores, name)}
    ${state.phase === 'play' && me.id !== state.judge && !playedIds.includes(me.id) ? `<div class="stack">${hand.map((card) => `<button data-card="${escapeHtml(card)}">${escapeHtml(card)}</button>`).join('')}</div>` : ''}
    ${state.phase === 'play' ? waitingFor(others.filter((id) => !playedIds.includes(id)), name) : ''}
    ${state.phase === 'judge' && me.id === state.judge ? `<div class="stack">${(state.table || []).map((card) => `<button data-pick="${escapeHtml(card)}">${escapeHtml(card)}</button>`).join('')}</div>` : ''}
    ${state.phase === 'judge' && me.id !== state.judge ? waitingFor([state.judge], name) : ''}
    ${state.phase === 'reveal' ? `<div class="banner">Winning card: ${escapeHtml(state.winnerCard)}</div>${me.id === state.judge ? '<button id="next">Next</button>' : waitingFor([state.judge], name)}` : ''}
    ${state.phase === 'done' ? '<div class="banner">Short set finished.</div>' : ''}
  `
}

function drawView(state, name) {
  const drawer = state.order[state.drawerIndex]
  const mineDraw = me.id === drawer
  const word = mineDraw ? state.word : `${(state.word || '?')[0] || '?'}`
  const guessed = Boolean(state.guesses?.[me.id])
  return `
    <h2>Draw and guess</h2>
    <p>${escapeHtml(name(drawer))} is drawing. ${mineDraw ? `Word: ${escapeHtml(state.word || '')}` : `Word starts with ${escapeHtml(word)}`}</p>
    ${scoreLine(state.scores, name)}
    <div class="canvas-wrap"><canvas id="pad" width="640" height="360"></canvas></div>
    ${mineDraw ? '<div class="row"><button id="undo" class="secondary">Undo</button><button id="next">Next drawer</button></div>' : guessed ? '<p class="muted">You already guessed the word.</p>' : `<input id="guess" placeholder="Guess" /><button id="send-guess">Guess</button>`}
    ${state.phase === 'done' ? '<div class="banner">Everyone drew once.</div>' : ''}
  `
}

function phoneView(state, name) {
  if (state.phase === 'done') {
    return `<h2>Drawing telephone</h2>${Object.entries(state.books || {}).map(([owner, book]) => `<div class="panel"><strong>${escapeHtml(name(owner))}</strong>${book.map((entry) => `<p>${entry.drawing ? `<img alt="" src="${entry.drawing}" style="max-width:100%" />` : escapeHtml(entry.text || '')}</p>`).join('')}</div>`).join('')}`
  }
  const prompt = state.prompt || {}
  const submitted = Boolean(state.inbox?.[me.id])
  const waiting = state.order.filter((id) => !state.inbox?.[id])
  return `
    <h2>Drawing telephone · step ${state.step + 1}</h2>
    ${submitted ? '<p class="muted">You already sent this step.</p>' : state.phase === 'draw' ? `<p>${escapeHtml(prompt.text || '')}</p><div class="canvas-wrap"><canvas id="pad" width="640" height="360"></canvas></div><div class="row"><button id="undo" class="secondary">Undo</button><button id="send-drawing">Pass drawing</button></div>` : `<p>Guess the drawing.</p>${prompt.drawing ? `<img alt="" src="${prompt.drawing}" style="max-width:100%" />` : ''}<input id="guess" /><button id="send-guess">Pass guess</button>`}
    ${waitingFor(waiting, name)}
  `
}

function justView(state, name) {
  const guesser = state.order[state.guesserIndex]
  const clues = state.phase === 'guess' || state.phase === 'reveal' || state.phase === 'done' ? (state.last?.clues || visibleClues({ clues: state.clues || {} })) : []
  const cluedIds = state.cluedIds || Object.keys(state.clues || {})
  const others = state.order.filter((id) => id !== guesser)
  return `
    <h2>Just One</h2>
    <p>Guesser: ${escapeHtml(name(guesser))}. Score ${state.score}/5.</p>
    ${me.id !== guesser && state.phase === 'clue' && !cluedIds.includes(me.id) ? `<div class="secret">${escapeHtml(state.secretWord || '')}</div><input id="clue" placeholder="One word" /><button id="send-clue">Send clue</button>` : ''}
    ${me.id === guesser && state.phase === 'clue' ? '<p>Look away while the others write clues.</p>' : ''}
    ${state.phase === 'clue' ? waitingFor(others.filter((id) => !cluedIds.includes(id)), name) : ''}
    ${state.phase === 'guess' && me.id === guesser ? `<p>${(state.visible || []).map(escapeHtml).join(', ') || 'Every clue cancelled.'}</p><input id="guess" /><button id="send-guess">Guess</button>` : ''}
    ${state.phase === 'guess' && me.id !== guesser ? `<p>Clues: ${(state.visible || []).map(escapeHtml).join(', ') || 'Every clue cancelled.'}</p>${waitingFor([guesser], name)}` : ''}
    ${state.phase === 'reveal' ? `<div class="banner">Word: ${escapeHtml(state.last?.word || '')}. Guess: ${escapeHtml(state.last?.guess || '')}.</div><button id="next">Next word</button>` : ''}
    ${state.phase === 'done' ? '<div class="banner">Short word list finished.</div>' : ''}
  `
}

function codeView(state, name) {
  const master = state.spymasters[state.turn] === me.id
  const canGuess = state.phase === 'guess' && state.teams[state.turn].includes(me.id) && !master
  return `
    <h2>Codenames · ${state.turn}</h2>
    <p>Red left ${state.score.red}. Blue left ${state.score.blue}. ${state.clue ? `Clue ${escapeHtml(state.clue.word)} ${state.clue.count}` : ''}</p>
    <div class="board">${state.board.map((card, index) => `<button class="tile ${card.type || ''} ${card.revealed ? 'revealed' : ''}" data-index="${index}" ${canGuess && !card.revealed ? '' : 'disabled'}>${escapeHtml(card.word)}</button>`).join('')}</div>
    ${state.phase === 'clue' && master ? `<input id="clue" placeholder="Clue" /><input id="count" type="number" min="1" max="9" value="1" /><button id="send-clue">Give clue</button>` : ''}
    ${state.phase === 'clue' && !master ? waitingFor([state.spymasters[state.turn]], name) : ''}
    ${canGuess ? '<button id="pass" class="secondary">End guessing</button>' : ''}
    ${state.phase === 'done' ? `<div class="banner">${state.winner} wins.</div>` : ''}
    <p class="muted">Spymasters: ${escapeHtml(name(state.spymasters.red))} / ${escapeHtml(name(state.spymasters.blue))}</p>
  `
}

function herdView(state, name) {
  const answeredIds = state.answeredIds || Object.keys(state.answers || {})
  return `
    <h2>Herd mentality</h2>
    <p>${state.order.map((id) => `${escapeHtml(name(id))}: ${state.cows[id]} cows`).join(' · ')}</p>
    ${state.phase === 'answer' ? `<div class="panel">${escapeHtml(state.questions[state.index])}</div>` : ''}
    ${state.phase === 'answer' && !answeredIds.includes(me.id) ? `<input id="answer" placeholder="Your answer" /><button id="send-answer">Lock answer</button>` : ''}
    ${state.phase === 'answer' ? waitingFor(state.order.filter((id) => !answeredIds.includes(id)), name) : ''}
    ${state.phase === 'reveal' ? `<div class="panel">${Object.entries(state.last.answers).map(([id, answer]) => `<div>${escapeHtml(name(id))}: ${escapeHtml(answer)}</div>`).join('')}</div><button id="next">Next</button>` : ''}
    ${state.phase === 'done' ? '<div class="banner">Fewest cows wins the short game.</div>' : ''}
  `
}

function scoreLine(scores, name) {
  return `<p>${Object.entries(scores || {}).map(([id, score]) => `${escapeHtml(name(id))} ${score}`).join(' · ')}</p>`
}

function cardButton(id, mode = 'play') {
  return `<button data-card="${id}" data-mode="${mode}">${cardFace(id)}</button>`
}

function cardFace(id) {
  const n = String(id).padStart(2, '0')
  return `<div class="card-face"><img class="card-art" src="./cards/${n}.jpg" alt="Picture ${id}" /></div>`
}

function footer() {
  return `<footer>Unofficial fan rules. Picture cards are free-to-use photographs, not Dixit art. Cards Against Humanity text is CC BY-NC-SA. This site is non-commercial. <a href="./licenses/NOTICES.md">Credits</a></footer>`
}

function bind() {
  document.querySelector('#name')?.addEventListener('change', (event) => {
    me.name = event.target.value.trim()
    localStorage.setItem('party-name', me.name)
  })
  document.querySelector('#create')?.addEventListener('click', createRoom)
  document.querySelector('#join')?.addEventListener('click', joinRoom)
  document.querySelectorAll('[data-game]').forEach((button) => button.addEventListener('click', () => begin(button.dataset.game)))
  document.querySelector('#leave')?.addEventListener('click', leaveGame)
  document.querySelector('#next')?.addEventListener('click', () => act({ type: 'NEXT' }))
  document.querySelector('#draw')?.addEventListener('click', () => act({ type: 'DRAW' }))
  document.querySelector('#yes')?.addEventListener('click', () => act({ type: 'VOTE_ACCUSE', yes: true }))
  document.querySelector('#no')?.addEventListener('click', () => act({ type: 'VOTE_ACCUSE', yes: false }))
  document.querySelector('#pass')?.addEventListener('click', () => act({ type: 'PASS' }))
  document.querySelector('#send-clue')?.addEventListener('click', sendClue)
  document.querySelector('#send-guess')?.addEventListener('click', sendGuess)
  document.querySelector('#send-answer')?.addEventListener('click', () => act({ type: 'ANSWER', text: value('#answer') }))
  document.querySelector('#send-drawing')?.addEventListener('click', sendDrawing)
  document.querySelector('#guess-loc-btn')?.addEventListener('click', () => act({ type: 'GUESS', location: value('#guess-loc') }))
  document.querySelectorAll('[data-card]').forEach((button) => button.addEventListener('click', () => playCard(button)))
  document.querySelectorAll('[data-pick]').forEach((button) => button.addEventListener('click', () => act({ type: 'PICK', card: button.dataset.pick })))
  document.querySelectorAll('[data-accuse]').forEach((button) => button.addEventListener('click', () => act({ type: 'ACCUSE', target: button.dataset.accuse })))
  document.querySelectorAll('[data-row]').forEach((button) => button.addEventListener('click', () => act({ type: 'TAKE_ROW', row: Number(button.dataset.row) })))
  document.querySelectorAll('[data-index]').forEach((button) => button.addEventListener('click', () => act({ type: 'GUESS', index: Number(button.dataset.index) })))
  document.querySelector('#guess')?.addEventListener('input', syncGuessReadout)
  document.querySelector('#undo')?.addEventListener('click', undoStroke)
  setupPad()
}

function syncGuessReadout() {
  const slider = document.querySelector('#guess[type="range"]')
  if (!slider) return
  const value = slider.value
  const label = document.querySelector('#guess-value')
  const mark = document.querySelector('#guess-mark')
  if (label) label.textContent = value
  if (mark) mark.style.left = `${value}%`
}

function value(selector) {
  return document.querySelector(selector)?.value || ''
}

async function createRoom() {
  const name = value('#name') || 'Player'
  const password = value('#password')
  me.name = name
  localStorage.setItem('party-name', name)
  homeError = ''
  if (!password) {
    homeError = 'Enter the room password.'
    render(true)
    return
  }
  if (!me.id) {
    homeError = 'Still connecting. Try again in a moment.'
    render(true)
    return
  }
  const id = roomCode()
  const next = {
    id,
    hostId: me.id,
    hostSeenAt: Date.now(),
    players: { [me.id]: { id: me.id, name, joinedAt: Date.now(), lastSeen: Date.now() } },
    gameId: null,
    statePublic: null,
    updatedAt: Date.now()
  }
  try {
    await backend.createRoom(next, password)
  } catch (error) {
    homeError = 'Could not create a room. Check the password.'
    render(true)
    return
  }
  location.hash = `room-${id}`
  screen = 'room'
  room = next
  enterRoom(id)
  render(true)
}

async function joinRoom() {
  const code = value('#code').trim().toUpperCase()
  const name = value('#name') || 'Player'
  me.name = name
  localStorage.setItem('party-name', name)
  location.hash = `room-${code}`
  screen = 'room'
  enterRoom(code)
  render(true)
}

async function begin(gameId) {
  if (room.hostId !== me.id) return
  const players = playerList(room)
  const game = GAMES.find((item) => item.id === gameId)
  if (!game || players.length < game.min || players.length > game.max || players.length < 3) return
  await publishState(startGame(gameId, players))
}

async function leaveGame() {
  if (room.hostId !== me.id) return
  room.gameId = null
  room.statePublic = null
  secret = { state: null }
  await backend.writeSecret(room.id, secret)
  await backend.writeRoom(room)
}

async function act(action) {
  if (!room?.gameId) return
  await backend.addIntent(room.id, {
    id: uid(),
    playerId: me.id,
    action,
    at: Date.now()
  })
}

function sendClue() {
  const clue = value('#clue')
  const count = value('#count')
  const state = viewState()
  if (state.game === 'codenames') act({ type: 'CLUE', word: clue, count })
  else act({ type: 'CLUE', clue })
}

function sendGuess() {
  const state = viewState()
  if (state.game === 'wavelength') act({ type: 'GUESS', value: Number(value('#guess')) })
  else if (state.game === 'skribbl') act({ type: 'GUESS', text: value('#guess') })
  else if (state.game === 'drawphone') act({ type: 'SUBMIT', text: value('#guess') })
  else act({ type: 'GUESS', guess: value('#guess') })
}

function playCard(button) {
  const card = button.dataset.card
  const state = viewState()
  if (state.game === 'dixit' && state.phase === 'clue') act({ type: 'CLUE', clue: value('#clue'), card })
  else if (state.game === 'dixit' && state.phase === 'play') act({ type: 'PLAY', card })
  else if (state.game === 'dixit') act({ type: 'VOTE', card })
  else if (state.game === 'take5') act({ type: 'PLAY', card })
  else if (state.game === 'uno') {
    const handCard = (state.hands[me.id] || []).find((item) => String(item.id) === card)
    const color = handCard?.color === 'wild' ? prompt('Color: red, yellow, green, or blue', 'red') : undefined
    act({ type: 'PLAY', cardId: handCard.id, color })
  } else act({ type: 'PLAY', card })
}

let localStrokes = []
let localStrokeKey = ''

function padStrokes() {
  const state = viewState()
  if (state?.game === 'drawphone') {
    const key = `${room?.id || ''}:${state.step}:${state.phase}`
    if (key !== localStrokeKey) {
      localStrokeKey = key
      localStrokes = []
    }
    return localStrokes
  }
  return state?.strokes || []
}

function paintPad(canvas) {
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#111'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  padStrokes().forEach((stroke) => drawStroke(ctx, stroke))
}

function undoStroke() {
  const state = viewState()
  if (state?.game === 'skribbl') {
    if (state.order[state.drawerIndex] === me.id) act({ type: 'UNDO' })
    return
  }
  if (state?.game === 'drawphone' && state.phase === 'draw' && !state.inbox?.[me.id]) {
    padStrokes()
    if (!localStrokes.length) return
    localStrokes.pop()
    const canvas = document.querySelector('#pad')
    if (canvas) paintPad(canvas)
  }
}

function setupPad() {
  const canvas = document.querySelector('#pad')
  if (!canvas) return
  paintPad(canvas)
  const state = viewState()
  if (state?.game === 'skribbl' && state.order[state.drawerIndex] !== me.id) return
  if (state?.game === 'drawphone' && (state.phase !== 'draw' || state.inbox?.[me.id])) return
  let drawing = false
  let current = []
  const ctx = canvas.getContext('2d')
  const point = (event) => {
    const rect = canvas.getBoundingClientRect()
    const source = event.touches ? event.touches[0] : event
    return { x: ((source.clientX - rect.left) / rect.width) * canvas.width, y: ((source.clientY - rect.top) / rect.height) * canvas.height }
  }
  const start = (event) => { drawing = true; current = [point(event)] }
  const move = (event) => {
    if (!drawing) return
    event.preventDefault()
    current.push(point(event))
    drawStroke(ctx, current)
  }
  const end = () => {
    if (!drawing) return
    drawing = false
    if (!current.length) return
    if (viewState()?.game === 'skribbl') act({ type: 'STROKE', stroke: current })
    if (viewState()?.game === 'drawphone') localStrokes.push(current)
  }
  canvas.addEventListener('pointerdown', start)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
}

function drawStroke(ctx, stroke) {
  if (!stroke?.length) return
  ctx.beginPath()
  ctx.moveTo(stroke[0].x, stroke[0].y)
  stroke.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y))
  ctx.stroke()
}

function sendDrawing() {
  const canvas = document.querySelector('#pad')
  act({ type: 'SUBMIT', drawing: canvas.toDataURL('image/png') })
}

window.__partyTest = { startGame, reduceGame, gamesForCount, splitState, mergeView }
