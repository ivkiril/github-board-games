import qrcode from 'qrcode-generator'
import { gamesForCount, GAMES, rulesFor, gameName, gameBlurb } from './catalog.js'
import { localBackend } from './net/local.js'
import { firebaseBackend } from './net/firebase.js'
import { supabaseBackend } from './net/supabase.js'
import { startGame, reduceGame, dropPlayer, visibleClues, locationNames } from './games/engine.js'
import { splitState, mergeView } from './games/privacy.js'
import { ensureSession, rotatePlayers, nextStarterId, addSessionScores, sessionPoints } from './games/session.js'
import { roomCode, uid, playerList, escapeHtml, now } from './util.js'
import { roomCodeFromLocation, roomJoinUrl as buildRoomJoinUrl, roomPageUrl } from './room-url.js'
import { t, getLang, setLang, content, contentUpper, locationLabel, roleLabel, parseUnoColor, knownError, applyDocumentLang } from './i18n.js'
import firebaseConfig from './firebase-config.js'
import supabaseConfig from './supabase-config.js'
import locations from './data/spyfall-locations.json' with { type: 'json' }

const SITE_URL = 'https://ivkiril.github.io/github-board-games/'
const app = document.querySelector('#app')
const backend = supabaseConfig
  ? supabaseBackend(supabaseConfig)
  : firebaseConfig
    ? firebaseBackend(firebaseConfig)
    : localBackend()

let me = { id: null, name: storedGet('party-name') }
let room = null
let mine = null
let secret = null
let screen = 'home'
let stops = []
let applying = false
let writeLock = 0
let pendingRoom = undefined
let askedJoin = ''
let heartbeat = null
let bootError = ''
let homeError = ''
let pendingIntents = []
let lastRoomKey = ''
let lastMineKey = ''
let lastScreen = ''
let lastLang = ''
let timeoutSent = false
let intentsDirty = false
let seenIntents = new Set()
let seatedOnce = false
let leavingRoom = false
let confirmAsk = null
let roomError = ''

boot()

async function boot() {
  applyDocumentLang()
  render(true)
  setInterval(tickTimer, 1000)
  setInterval(() => {
    backend.expireRooms?.().catch(() => {})
  }, 60000)
  try {
    me.id = await backend.signIn()
    try {
      await backend.expireRooms?.()
    } catch {
      // Room cleanup should not block sign-in.
    }
    const code = roomFromLocation()
    if (code) {
      screen = 'room'
      try {
        enterRoom(code)
      } catch {
        retryRoom(code)
      }
    }
    render(true)
  } catch (error) {
    bootError = knownError(error?.message) || t('app.signInFailed')
    render(true)
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resumeRoom()
  })
  window.addEventListener('pageshow', () => resumeRoom())
  window.addEventListener('online', () => resumeRoom())
  window.addEventListener('focus', () => resumeRoom())
}

function storedGet(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function storedSet(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // DuckDuckGo and private tabs can reject writes; the room still has to load.
  }
}

function roomFromLocation() {
  return roomCodeFromLocation(location)
}

function roomJoinUrl(code) {
  return buildRoomJoinUrl(location, code)
}

function rememberRoom(code) {
  if (!code) return
  storedSet('party-room', code)
  try {
    const next = roomPageUrl(location, code)
    const current = `${location.pathname}${location.search}${location.hash}`
    if (next !== current) history.replaceState(null, '', next)
  } catch {
    // Keep the current address if the browser blocks URL rewriting.
  }
}

function clearWatch() {
  stops.forEach((stop) => stop?.())
  stops = []
  clearInterval(heartbeat)
  pendingIntents = []
  pendingRoom = undefined
  timeoutSent = false
  intentsDirty = false
  seenIntents = new Set()
  hostWatching = ''
}

async function pullRoom(code) {
  if (!code || !backend.readRoom) return
  try {
    const next = await backend.readRoom(code)
    if (applying || writeLock) {
      pendingRoom = next
      return
    }
    applyWatchedRoom(next)
  } catch {
    // Phone wake-up can fail the first read; keep the last room and retry.
  }
}

async function resumeRoom() {
  if (screen !== 'room') return
  const code = room?.id || roomFromLocation()
  if (!code) return
  try {
    me.id = await backend.signIn()
  } catch {
    return
  }
  applying = false
  writeLock = 0
  askedJoin = ''
  const wasSeated = Boolean(room?.players?.[me.id])
  enterRoom(code)
  seatedOnce = wasSeated
  await pullRoom(code)
  await touch()
  render(true)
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
    scores: next.scores,
    starterId: next.starterId,
    banned: next.banned || {},
    players
  })
}

function applyWatchedRoom(next) {
  if (leavingRoom) {
    room = next
    return
  }
  if (!next) {
    if (seatedOnce || room) {
      goHome(t('room.expired'))
      return
    }
    room = null
    render()
    return
  }
  if (next) ensureSession(next)
  if (seatedOnce && next && me.id && !next.players?.[me.id]) {
    handleRemoved(next)
    return
  }
  if (next?.players?.[me.id]) seatedOnce = true
  const key = roomFingerprint(next)
  const changed = key !== lastRoomKey
  room = next
  maybeClaimHost()
  maybeJoin()
  if (changed) render()
}

function beginRoomWrite() {
  writeLock += 1
}

function endRoomWrite() {
  writeLock = Math.max(0, writeLock - 1)
  if (writeLock || applying) return
  if (pendingRoom !== undefined) {
    const next = pendingRoom
    pendingRoom = undefined
    applyWatchedRoom(next)
  }
}

function enterRoom(code) {
  seatedOnce = false
  leavingRoom = false
  roomError = ''
  clearWatch()
  stops.push(backend.watchRoom(code, (next) => {
    if (applying || writeLock) {
      pendingRoom = next
      return
    }
    applyWatchedRoom(next)
  }))
  stops.push(backend.watchPrivate(code, me.id, (next) => {
    const key = JSON.stringify(next)
    const changed = key !== lastMineKey
    mine = next
    if (changed) render()
  }))
  heartbeat = setInterval(() => {
    touch()
    pullRoom(code)
    if (room && me.id && !room.players?.[me.id]) {
      if (seatedOnce) {
        handleRemoved(room)
        return
      }
      askedJoin = ''
      maybeJoin()
    }
  }, 4000)
  pullRoom(code)
  rememberRoom(code)
  retryRoom(code)
}

async function retryRoom(code) {
  for (let attempt = 0; attempt < 6 && screen === 'room' && !room; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)))
    if (screen !== 'room' || room) return
    await pullRoom(code)
  }
  if (screen === 'room' && !room && !leavingRoom) goHome(t('room.expired'))
}

async function maybeJoin() {
  if (!room || room.players?.[me.id] || !me.name) return
  if (room.banned?.[me.id]) {
    roomError = t('room.banned')
    render()
    return
  }
  if (Object.keys(room.players || {}).length >= 10) return
  if (room.hostId === me.id) {
    room.players[me.id] = { id: me.id, name: me.name, joinedAt: Date.now(), lastSeen: Date.now() }
    beginRoomWrite()
    try {
      await backend.writeRoom(room)
    } finally {
      endRoomWrite()
    }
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
  beginRoomWrite()
  try {
    await backend.writeRoom(room)
  } finally {
    endRoomWrite()
  }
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
  beginRoomWrite()
  try {
    await backend.touchRoom(room)
  } finally {
    endRoomWrite()
  }
}

async function applyIntents(intents) {
  if (room?.hostId !== me.id) return
  if (applying) {
    intentsDirty = true
    return
  }
  applying = true
  beginRoomWrite()
  try {
    let state = secret?.state || null
    let changedPlayers = false
    let changedGame = false
    for (const intent of intents) {
      if (seenIntents.has(intent.id)) continue
      if (intent.action?.type === 'JOIN') {
        if (room.banned?.[intent.playerId]) {
          seenIntents.add(intent.id)
          await backend.deleteIntent(room.id, intent.id)
        } else if (!room.players[intent.playerId] && Object.keys(room.players).length < 10) {
          room.players[intent.playerId] = {
            id: intent.playerId,
            name: intent.action.name || t('game.player'),
            joinedAt: Date.now(),
            lastSeen: Date.now()
          }
          ensureSession(room)
          changedPlayers = true
          seenIntents.add(intent.id)
          if (changedPlayers) await backend.writeRoom(room)
          await backend.deleteIntent(room.id, intent.id)
        } else {
          seenIntents.add(intent.id)
          await backend.deleteIntent(room.id, intent.id)
        }
      } else if (intent.action?.type === 'LEAVE') {
        if (state && changedGame) {
          await publishState(state)
          changedGame = false
        }
        seenIntents.add(intent.id)
        await backend.deleteIntent(room.id, intent.id)
        await removePlayer(intent.playerId, false)
        state = secret?.state || null
      } else if (!room.gameId) {
        seenIntents.add(intent.id)
        await backend.deleteIntent(room.id, intent.id)
      } else if (state) {
        if (!state.order?.includes(intent.playerId)) {
          seenIntents.add(intent.id)
          await backend.deleteIntent(room.id, intent.id)
        } else {
          state = reduceGame(state, { ...intent.action, playerId: intent.playerId })
          changedGame = true
          seenIntents.add(intent.id)
          await backend.deleteIntent(room.id, intent.id)
        }
      }
    }
    if (changedPlayers) await backend.writeRoom(room)
    if (state && changedGame) await publishState(state)
  } finally {
    applying = false
    endRoomWrite()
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
  beginRoomWrite()
  try {
    await backend.writeSecret(room.id, secret)
    await Promise.all(Object.entries(split.privates).map(([id, data]) => backend.writePrivate(room.id, id, data)))
    await backend.writeRoom(room)
  } finally {
    endRoomWrite()
  }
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
  if (!force && screen === lastScreen && roomKey === lastRoomKey && mineKey === lastMineKey && lastLang === getLang()) return
  const saved = captureInputs()
  if (screen === 'home') app.innerHTML = homeHtml()
  else if (screen === 'room' && !me.name) app.innerHTML = joinPromptHtml()
  else if (!room) app.innerHTML = roomBarHtml() + `<div class="panel">${escapeHtml(t('room.looking'))}</div>` + footer()
  else if (me.id && !room.players?.[me.id]) app.innerHTML = notSeatedHtml()
  else if (!room.gameId) app.innerHTML = lobbyHtml()
  else app.innerHTML = gameHtml()
  if (confirmAsk) app.innerHTML += confirmHtml()
  restoreInputs(saved)
  bind()
  lockSpectator()
  syncGuessReadout()
  lastRoomKey = roomKey
  lastMineKey = mineKey
  lastScreen = screen
  lastLang = getLang()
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

function langSwitchHtml() {
  const lang = getLang()
  return `
      <div>
        <div class="muted">${escapeHtml(t('home.language'))}</div>
        <div class="lang-row">
          <button type="button" data-lang="en" class="${lang === 'en' ? 'active' : 'secondary'}">${escapeHtml(t('home.langEn'))}</button>
          <button type="button" data-lang="bg" class="${lang === 'bg' ? 'active' : 'secondary'}">${escapeHtml(t('home.langBg'))}</button>
        </div>
      </div>
  `
}

function homeHtml() {
  return `
    <h1>${escapeHtml(t('home.title'))}</h1>
    <p>${escapeHtml(t('home.lead'))}</p>
    ${bootError ? `<div class="error">${escapeHtml(bootError)}</div>` : ''}
    ${homeError ? `<div class="error">${escapeHtml(homeError)}</div>` : ''}
    <div class="panel stack">
      ${langSwitchHtml()}
      <label>${escapeHtml(t('home.name'))}<input id="name" value="${escapeHtml(me.name)}" maxlength="18" /></label>
      <label>${escapeHtml(t('home.password'))}<input id="password" type="password" autocomplete="off" /></label>
      <button id="create" ${me.id ? '' : 'disabled'}>${escapeHtml(t('home.create'))}</button>
      <label>${escapeHtml(t('home.code'))}<input id="code" maxlength="4" placeholder="ABCD" /></label>
      <button id="join" class="secondary" ${me.id ? '' : 'disabled'}>${escapeHtml(t('home.join'))}</button>
      <p class="muted">${me.id ? (backend.kind === 'local' ? escapeHtml(t('home.localHint')) : escapeHtml(t('home.liveHint'))) : escapeHtml(t('home.connecting'))}</p>
    </div>
    ${footer()}
  `
}

function siteQrSvg(text) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const modules = qr.getModuleCount()
  const margin = 2
  const size = modules + margin * 2
  let cells = ''
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (qr.isDark(row, col)) cells += `<rect x="${col + margin}" y="${row + margin}" width="1" height="1"/>`
    }
  }
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeHtml(t('room.qrAlt'))}"><rect width="${size}" height="${size}" fill="#fff"/>${cells}</svg>`
}

function inviteHtml(code = room?.id || roomFromLocation()) {
  if (!code) return ''
  const joinUrl = roomJoinUrl(code)
  const count = room ? playerList(room).length : 0
  return `
    <div class="panel invite">
      ${siteQrSvg(joinUrl)}
      <p>${escapeHtml(t('room.scan'))}</p>
      <p><a href="${SITE_URL}">${escapeHtml(SITE_URL)}</a></p>
      <p class="room-code">${escapeHtml(t('room.code', { code }))}</p>
      ${count ? `<p class="muted">${escapeHtml(t('room.share', { count }))}</p>` : ''}
    </div>
  `
}

function notSeatedHtml() {
  const code = room?.id || roomFromLocation()
  return `
    <h1>${escapeHtml(t('room.title', { code }))}</h1>
    ${roomBarHtml()}
    ${roomError ? `<div class="error">${escapeHtml(roomError)}</div>` : `<div class="panel">${escapeHtml(t('room.looking'))}</div>`}
    ${footer()}
  `
}

function joinPromptHtml() {
  const code = roomFromLocation()
  return `
    <h1>${escapeHtml(t('room.title', { code }))}</h1>
    ${roomBarHtml()}
    <div class="panel stack">${langSwitchHtml()}</div>
    ${inviteHtml(code)}
    ${roomError ? `<div class="error">${escapeHtml(roomError)}</div>` : ''}
    <div class="panel stack">
      <label>${escapeHtml(t('home.name'))}<input id="name" value="${escapeHtml(me.name)}" maxlength="18" /></label>
      <button id="join-scan" ${me.id && !room?.banned?.[me.id] ? '' : 'disabled'}>${escapeHtml(t('home.join'))}</button>
    </div>
    ${footer()}
  `
}

function lobbyHtml() {
  const players = playerList(room)
  const host = room.hostId === me.id
  return `
    <h1>${escapeHtml(t('room.title', { code: room.id }))}</h1>
    ${roomBarHtml()}
    <div class="panel stack">${langSwitchHtml()}</div>
    ${inviteHtml(room.id)}
    ${roomError ? `<div class="error">${escapeHtml(roomError)}</div>` : ''}
    ${playersHtml(players)}
    ${leaderboardHtml(players)}
    <div class="game-grid" style="margin-top:12px">
      ${GAMES.map((game) => {
        const fits = players.length >= game.min && players.length <= game.max
        const canStart = host && players.length >= 3 && fits
        return `<div class="panel game-card"><strong>${escapeHtml(gameName(game.id))}</strong><small>${game.min}–${game.max} · ${escapeHtml(gameBlurb(game.id))}</small><p class="rules">${escapeHtml(rulesFor(game.id))}</p><button data-game="${game.id}" ${canStart ? '' : 'disabled'}>${escapeHtml(t('room.start', { name: gameName(game.id) }))}</button></div>`
      }).join('')}
    </div>
    ${players.length < 3 ? `<p>${escapeHtml(t('room.needPlayers'))}</p>` : ''}
    ${footer()}
  `
}

function leaderboardHtml(players) {
  const scores = room.scores || {}
  const ranked = players.slice().sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0) || a.joinedAt - b.joinedAt)
  const starter = players.find((player) => player.id === room.starterId) || players[0]
  return `
    <div class="panel leaderboard">
      <strong>${escapeHtml(t('room.leaderboard'))}</strong>
      <ol>${ranked.map((player) => `<li>${escapeHtml(t('room.score', { name: player.name, score: scores[player.id] || 0 }))}</li>`).join('')}</ol>
      ${starter ? `<p class="muted">${escapeHtml(t('room.startsNext', { name: starter.name }))}</p>` : ''}
    </div>
  `
}

function gameHtml() {
  const state = viewState()
  if (!state) return `<div class="panel">${escapeHtml(t('game.loading'))}</div>` + footer()
  const players = playerList(room)
  const name = (id) => players.find((p) => p.id === id)?.name || t('game.player')
  const playing = state.order?.includes(me.id)
  return `${roomBarHtml()}${room.hostId === me.id ? `<button id="leave" class="secondary">${escapeHtml(t('game.back'))}</button>` : ''}${inviteHtml(room.id)}${playersHtml(players)}<div class="stack" style="margin-top:12px">${playing ? '' : `<p class="muted">${escapeHtml(t('room.spectating'))}</p>`}<p class="rules">${escapeHtml(rulesFor(state.game))}</p>${renderState(state, name)}</div>${footer()}`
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
  return `<p>${escapeHtml(t('game.unknown'))}</p>`
}

function waitingFor(ids, name) {
  if (!ids.length) return ''
  return `<p class="muted">${escapeHtml(t('game.waiting', { names: ids.map((id) => name(id)).join(', ') }))}</p>`
}

function locationIdForName(name) {
  return locations.find((item) => item.name === name)?.id || ''
}

function dixitView(state, name) {
  const playing = state.order?.includes(me.id)
  const hand = state.hands?.[me.id] || []
  const playedIds = state.playedIds || Object.keys(state.played || {})
  const voted = state.votes || {}
  const others = state.order.filter((id) => id !== state.storyteller)
  const pickFromHand = playing && (
    (state.phase === 'clue' && me.id === state.storyteller) ||
    (state.phase === 'play' && me.id !== state.storyteller && !playedIds.includes(me.id))
  )
  const voteFromTable = playing && state.phase === 'vote' && me.id !== state.storyteller && voted[me.id] == null
  const faceDownCount = state.phase === 'clue' || state.phase === 'play'
    ? (state.tableCount ?? playedIds.length)
    : 0
  const tableCards = state.phase === 'vote' ? (state.table || []) : []
  const revealed = state.phase === 'scored' ? Object.entries(state.reveal || {}) : []
  return `
    <h2>${escapeHtml(t('dixit.title', { round: state.round }))}</h2>
    <p>${escapeHtml(t('dixit.storyteller', { name: name(state.storyteller) }))} ${state.clue ? `${escapeHtml(t('dixit.clue', { clue: '' }))}<strong>${escapeHtml(state.clue)}</strong>` : escapeHtml(t('dixit.waitClue'))}</p>
    ${scoreLine(state.scores, name)}
    <div class="zone table-zone">
      <h3>${escapeHtml(t('dixit.table'))}</h3>
      ${voteFromTable ? `<p class="muted">${escapeHtml(t('dixit.pickTable'))}</p>` : ''}
      ${faceDownCount ? `<div class="table-cards">${Array.from({ length: faceDownCount }, () => cardBack()).join('')}</div>` : ''}
      ${tableCards.length ? `<div class="table-cards">${tableCards.map((id) => voteFromTable && id !== state.myCard ? cardButton(id, 'vote') : cardFace(id)).join('')}</div>` : ''}
      ${revealed.length ? `<div class="table-cards">${revealed.map(([owner, id]) => `<div>${cardFace(id)}<small>${escapeHtml(name(owner))}</small></div>`).join('')}</div>` : ''}
      ${!faceDownCount && !tableCards.length && !revealed.length ? `<p class="muted">${escapeHtml(t('dixit.tableEmpty'))}</p>` : ''}
    </div>
    ${state.phase === 'clue' && me.id === state.storyteller ? `<input id="clue" placeholder="${escapeHtml(t('dixit.cluePlaceholder'))}" />` : ''}
    ${pickFromHand ? `<p class="muted">${escapeHtml(t('dixit.pickHand'))}</p>` : ''}
    ${playing ? `<div class="zone hand-zone"><h3>${escapeHtml(t('dixit.yourCards'))}</h3><div class="hand${pickFromHand ? '' : ' quiet'}">${hand.map((id) => pickFromHand ? cardButton(id) : cardFace(id)).join('')}</div></div>` : ''}
    ${state.phase === 'clue' && me.id !== state.storyteller ? waitingFor([state.storyteller], name) : ''}
    ${state.phase === 'play' ? waitingFor(others.filter((id) => !playedIds.includes(id)), name) : ''}
    ${state.phase === 'vote' ? waitingFor(others.filter((id) => voted[id] == null), name) : ''}
    ${state.phase === 'scored' ? `${me.id === state.storyteller ? `<button id="next">${escapeHtml(t('dixit.next'))}</button>` : waitingFor([state.storyteller], name)}` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('dixit.over'))}</div>` : ''}
  `
}

function spyView(state, name) {
  const mineRole = state.privateRoles?.[me.id] || {}
  const left = Math.max(0, Math.ceil((state.duration - (now() - state.startedAt)) / 1000))
  const accused = state.accusation?.target
  const votedIds = state.votedIds || Object.keys(state.votes || {})
  const voters = state.order.filter((id) => id !== accused)
  return `
    <h2>${escapeHtml(t('spy.title'))}</h2>
    <div class="timer">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</div>
    <div class="panel secret">${mineRole.spy ? escapeHtml(t('spy.youAreSpy')) : `${escapeHtml(locationLabel(locationIdForName(mineRole.location), mineRole.location || ''))} · ${escapeHtml(roleLabel(mineRole.role || ''))}`}</div>
    <div class="panel"><strong>${escapeHtml(t('spy.locations'))}</strong><div class="locations">${locationNames().map((item) => `<div>${escapeHtml(locationLabel(locationIdForName(item), item))}</div>`).join('')}</div></div>
    ${state.phase === 'talk' ? `<div class="row">${state.order.filter((id) => id !== me.id).map((id) => `<button data-accuse="${id}" class="secondary">${escapeHtml(name(id))}</button>`).join('')}</div>${mineRole.spy ? `<select id="guess-loc">${locationNames().map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(locationLabel(locationIdForName(item), item))}</option>`).join('')}</select><button id="guess-loc-btn">${escapeHtml(t('spy.guessLocation'))}</button>` : ''}` : ''}
    ${state.phase === 'accused' ? `<div class="banner">${escapeHtml(t('spy.accuses', { by: name(state.accusation.by), target: name(state.accusation.target) }))}</div>${me.id !== accused && !votedIds.includes(me.id) ? `<div class="row"><button id="yes">${escapeHtml(t('spy.yes'))}</button><button id="no" class="secondary">${escapeHtml(t('spy.no'))}</button></div>` : ''}${waitingFor(voters.filter((id) => !votedIds.includes(id)), name)}` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(state.winner === 'spy' ? t('spy.spyWins') : t('spy.tableWins'))} ${escapeHtml(t('spy.result', { location: locationLabel(locationIdForName(state.locationName), state.locationName || ''), spy: name(state.spy) }))}</div>` : ''}
  `
}

function waveScale(state, guessValue) {
  const mark = state.target != null ? `<div class="wave-mark" style="left:${Number(state.target)}%" title="${escapeHtml(t('wave.targetTitle', { n: Number(state.target) }))}"></div>` : ''
  const guess = guessValue != null ? `<div class="wave-guess" id="guess-mark" style="left:${Number(guessValue)}%"></div>` : ''
  return `
    <div class="panel wave-scale">
      <div class="wave-words"><span>0 · ${escapeHtml(content(state.left))}</span><span>${escapeHtml(content(state.right))} · 100</span></div>
      <div class="wave-track">${mark}${guess}</div>
      <div class="wave-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      ${state.target != null ? `<p class="muted">${escapeHtml(t('wave.mark', { n: state.target }))}</p>` : `<p class="muted">${escapeHtml(t('wave.hidden'))}</p>`}
    </div>
  `
}

function waveView(state, name) {
  const locked = state.locked || Object.keys(state.guesses || {})
  const others = state.order.filter((id) => id !== state.psychic)
  const guessing = state.phase === 'guess' && me.id !== state.psychic && !locked.includes(me.id)
  return `
    <h2>${escapeHtml(t('wave.title', { round: state.round }))}</h2>
    ${scoreLine(state.scores, name)}
    ${waveScale(state, guessing ? 50 : null)}
    ${state.phase === 'clue' && me.id === state.psychic ? `<input id="clue" placeholder="${escapeHtml(t('wave.cluePlaceholder'))}" /><button id="send-clue">${escapeHtml(t('wave.giveClue'))}</button>` : ''}
    ${state.phase === 'clue' && me.id !== state.psychic ? waitingFor([state.psychic], name) : ''}
    ${state.phase === 'guess' ? `<p>${escapeHtml(t('wave.clue', { clue: '' }))}<strong>${escapeHtml(state.clue)}</strong></p>` : ''}
    ${guessing ? `<p>${escapeHtml(t('wave.guessBefore'))} <strong id="guess-value">50</strong> ${escapeHtml(t('wave.guessAfter'))}</p><input id="guess" type="range" min="0" max="100" value="50" /><button id="send-guess">${escapeHtml(t('wave.lockGuess'))}</button>` : ''}
    ${state.phase === 'guess' ? waitingFor(others.filter((id) => !locked.includes(id)), name) : ''}
    ${state.phase === 'reveal' ? `<div class="banner">${escapeHtml(t('wave.reveal', { target: state.target, guesses: others.map((id) => t('wave.guessed', { name: name(id), value: state.guesses?.[id], points: state.points?.[id] ?? 0 })).join('. ') }))}</div>${me.id === state.psychic ? `<button id="next">${escapeHtml(t('wave.next'))}</button>` : waitingFor([state.psychic], name)}` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('wave.done'))}</div>` : ''}
    ${state.phase === 'guess' && locked.includes(me.id) ? `<p class="muted">${escapeHtml(t('wave.locked'))}</p>` : ''}
  `
}

function takeView(state, name) {
  const hand = state.hands?.[me.id] || []
  const playedIds = state.playedIds || Object.keys(state.played || {})
  return `
    <h2>${escapeHtml(t('take.title'))}</h2>
    <p>${state.order.map((id) => escapeHtml(t('take.bulls', { name: name(id), count: state.bulls[id] }))).join(' · ')}</p>
    ${state.rows.map((row, index) => `<div>${escapeHtml(t('take.row', { n: index + 1, cards: row.join(', ') }))}</div>`).join('')}
    ${state.phase === 'play' && !playedIds.includes(me.id) ? `<div class="row">${hand.map((card) => `<button data-card="${card}">${card}</button>`).join('')}</div>` : ''}
    ${state.phase === 'play' ? waitingFor(state.order.filter((id) => !playedIds.includes(id)), name) : ''}
    ${state.phase === 'choose' && me.id === state.chooser ? `<p>${escapeHtml(t('take.noFit', { card: state.pendingCard }))}</p><div class="row">${state.rows.map((_, index) => `<button data-row="${index}">${escapeHtml(t('take.rowBtn', { n: index + 1 }))}</button>`).join('')}</div>` : ''}
    ${state.phase === 'choose' && me.id !== state.chooser ? waitingFor([state.chooser], name) : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('take.done'))}</div>` : ''}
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
    <h2>${escapeHtml(t('uno.title'))}</h2>
    <p>${escapeHtml(t('uno.turn', { name: name(turn), color: t(`uno.${state.currentColor}`) }))}</p>
    <div class="top-wrap">${unoCard(top)}</div>
    ${me.id === turn && state.phase === 'play' ? `<div class="row">${hand.map((card) => unoCard(card, 'button')).join('')}</div><button id="draw" class="secondary">${escapeHtml(t('uno.draw'))}</button>` : waitingFor(state.phase === 'play' ? [turn] : [], name)}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('uno.out', { name: name(state.winner) }))}</div>` : ''}
  `
}

function cahView(state, name) {
  const hand = state.hands?.[me.id] || []
  const playedIds = state.playedIds || Object.keys(state.played || {})
  const others = state.order.filter((id) => id !== state.judge)
  return `
    <h2>${escapeHtml(t('cah.title', { round: state.round, max: state.maxRounds }))}</h2>
    <div class="panel"><strong>${escapeHtml(content(state.black.text))}</strong><br>${escapeHtml(t('cah.judge', { name: name(state.judge) }))}</div>
    ${scoreLine(state.scores, name)}
    ${state.phase === 'play' && me.id !== state.judge && !playedIds.includes(me.id) ? `<div class="stack">${hand.map((card) => `<button data-card="${escapeHtml(card)}">${escapeHtml(content(card))}</button>`).join('')}</div>` : ''}
    ${state.phase === 'play' ? waitingFor(others.filter((id) => !playedIds.includes(id)), name) : ''}
    ${state.phase === 'judge' && me.id === state.judge ? `<div class="stack">${(state.table || []).map((card) => `<button data-pick="${escapeHtml(card)}">${escapeHtml(content(card))}</button>`).join('')}</div>` : ''}
    ${state.phase === 'judge' && me.id !== state.judge ? waitingFor([state.judge], name) : ''}
    ${state.phase === 'reveal' ? `<div class="banner">${escapeHtml(t('cah.winning', { card: content(state.winnerCard) }))}</div>${me.id === state.judge ? `<button id="next">${escapeHtml(t('cah.next'))}</button>` : waitingFor([state.judge], name)}` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('cah.done'))}</div>` : ''}
  `
}

function drawView(state, name) {
  const drawer = state.order[state.drawerIndex]
  const mineDraw = me.id === drawer
  const shownWord = content(state.word || '')
  const word = mineDraw ? shownWord : `${(shownWord || '?')[0] || '?'}`
  const guessed = Boolean(state.guesses?.[me.id])
  return `
    <h2>${escapeHtml(t('draw.title'))}</h2>
    <p>${escapeHtml(t('draw.drawing', { name: name(drawer) }))} ${mineDraw ? escapeHtml(t('draw.word', { word: shownWord })) : escapeHtml(t('draw.startsWith', { letter: word }))}</p>
    ${scoreLine(state.scores, name)}
    <div class="canvas-wrap"><canvas id="pad" width="640" height="360"></canvas></div>
    ${mineDraw ? `<div class="row"><button id="undo" class="secondary">${escapeHtml(t('draw.undo'))}</button><button id="next">${escapeHtml(t('draw.nextDrawer'))}</button></div>` : guessed ? `<p class="muted">${escapeHtml(t('draw.already'))}</p>` : `<input id="guess" placeholder="${escapeHtml(t('draw.guessPlaceholder'))}" /><button id="send-guess">${escapeHtml(t('draw.guess'))}</button>`}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('draw.done'))}</div>` : ''}
  `
}

function phoneView(state, name) {
  if (state.phase === 'done') {
    return `<h2>${escapeHtml(t('phone.title'))}</h2>${Object.entries(state.books || {}).map(([owner, book]) => `<div class="panel"><strong>${escapeHtml(name(owner))}</strong>${book.map((entry) => `<p>${entry.drawing ? `<img alt="" src="${entry.drawing}" style="max-width:100%" />` : escapeHtml(entry.kind === 'prompt' ? content(entry.text || '') : (entry.text || ''))}</p>`).join('')}</div>`).join('')}`
  }
  const prompt = state.prompt || {}
  const submitted = Boolean(state.inbox?.[me.id])
  const waiting = state.order.filter((id) => !state.inbox?.[id])
  return `
    <h2>${escapeHtml(t('phone.step', { step: state.step + 1 }))}</h2>
    ${submitted ? `<p class="muted">${escapeHtml(t('phone.sent'))}</p>` : state.phase === 'draw' ? `<p>${escapeHtml(prompt.kind === 'prompt' ? content(prompt.text || '') : (prompt.text || ''))}</p><div class="canvas-wrap"><canvas id="pad" width="640" height="360"></canvas></div><div class="row"><button id="undo" class="secondary">${escapeHtml(t('draw.undo'))}</button><button id="send-drawing">${escapeHtml(t('phone.passDrawing'))}</button></div>` : `<p>${escapeHtml(t('phone.guessDrawing'))}</p>${prompt.drawing ? `<img alt="" src="${prompt.drawing}" style="max-width:100%" />` : ''}<input id="guess" /><button id="send-guess">${escapeHtml(t('phone.passGuess'))}</button>`}
    ${waitingFor(waiting, name)}
  `
}

function justView(state, name) {
  const guesser = state.order[state.guesserIndex]
  const clues = state.phase === 'guess' || state.phase === 'reveal' || state.phase === 'done' ? (state.last?.clues || visibleClues({ clues: state.clues || {} })) : []
  const cluedIds = state.cluedIds || Object.keys(state.clues || {})
  const others = state.order.filter((id) => id !== guesser)
  return `
    <h2>${escapeHtml(t('just.title'))}</h2>
    <p>${escapeHtml(t('just.guesser', { name: name(guesser), score: state.score }))}</p>
    ${me.id !== guesser && state.phase === 'clue' && !cluedIds.includes(me.id) ? `<div class="secret">${escapeHtml(content(state.secretWord || ''))}</div><input id="clue" placeholder="${escapeHtml(t('just.oneWord'))}" /><button id="send-clue">${escapeHtml(t('just.sendClue'))}</button>` : ''}
    ${me.id === guesser && state.phase === 'clue' ? `<p>${escapeHtml(t('just.lookAway'))}</p>` : ''}
    ${state.phase === 'clue' ? waitingFor(others.filter((id) => !cluedIds.includes(id)), name) : ''}
    ${state.phase === 'guess' && me.id === guesser ? `<p>${(state.visible || []).map(escapeHtml).join(', ') || escapeHtml(t('just.cancelled'))}</p><input id="guess" /><button id="send-guess">${escapeHtml(t('just.guess'))}</button>` : ''}
    ${state.phase === 'guess' && me.id !== guesser ? `<p>${escapeHtml(t('just.clues', { clues: (state.visible || []).join(', ') || t('just.cancelled') }))}</p>${waitingFor([guesser], name)}` : ''}
    ${state.phase === 'reveal' ? `<div class="banner">${escapeHtml(t('just.reveal', { word: content(state.last?.word || ''), guess: state.last?.guess || '' }))}</div><button id="next">${escapeHtml(t('just.next'))}</button>` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('just.done'))}</div>` : ''}
  `
}

function codeView(state, name) {
  const master = state.spymasters[state.turn] === me.id
  const team = state.teams[state.turn] || []
  const canGuess = state.phase === 'guess' && team.includes(me.id) && (!master || team.length === 1)
  return `
    <h2>${escapeHtml(t('code.title', { team: t(`code.${state.turn}`) }))}</h2>
    <p>${escapeHtml(t('code.left', { red: state.score.red, blue: state.score.blue }))} ${state.clue ? escapeHtml(t('code.clue', { word: state.clue.word, count: state.clue.count })) : ''}</p>
    <div class="board">${state.board.map((card, index) => `<button class="tile ${card.type || ''} ${card.revealed ? 'revealed' : ''}" data-index="${index}" ${canGuess && !card.revealed ? '' : 'disabled'}>${escapeHtml(contentUpper(card.word))}</button>`).join('')}</div>
    ${state.phase === 'clue' && master ? `<input id="clue" placeholder="${escapeHtml(t('code.cluePlaceholder'))}" /><input id="count" type="number" min="1" max="9" value="1" /><button id="send-clue">${escapeHtml(t('code.giveClue'))}</button>` : ''}
    ${state.phase === 'clue' && !master ? waitingFor([state.spymasters[state.turn]], name) : ''}
    ${canGuess ? `<button id="pass" class="secondary">${escapeHtml(t('code.endGuessing'))}</button>` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('code.wins', { winner: t(`code.${state.winner}`) }))}</div>` : ''}
    <p class="muted">${escapeHtml(t('code.spymasters', { red: name(state.spymasters.red), blue: name(state.spymasters.blue) }))}</p>
  `
}

function herdView(state, name) {
  const answeredIds = state.answeredIds || Object.keys(state.answers || {})
  return `
    <h2>${escapeHtml(t('herd.title'))}</h2>
    <p>${state.order.map((id) => escapeHtml(t('herd.cows', { name: name(id), count: state.cows[id] }))).join(' · ')}</p>
    ${state.phase === 'answer' ? `<div class="panel">${escapeHtml(content(state.questions[state.index]))}</div>` : ''}
    ${state.phase === 'answer' && !answeredIds.includes(me.id) ? `<input id="answer" placeholder="${escapeHtml(t('herd.answerPlaceholder'))}" /><button id="send-answer">${escapeHtml(t('herd.lock'))}</button>` : ''}
    ${state.phase === 'answer' ? waitingFor(state.order.filter((id) => !answeredIds.includes(id)), name) : ''}
    ${state.phase === 'reveal' ? `<div class="panel">${Object.entries(state.last.answers).map(([id, answer]) => `<div>${escapeHtml(name(id))}: ${escapeHtml(answer)}</div>`).join('')}</div><button id="next">${escapeHtml(t('herd.next'))}</button>` : ''}
    ${state.phase === 'done' ? `<div class="banner">${escapeHtml(t('herd.done'))}</div>` : ''}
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
  return `<div class="card-face"><img class="card-art" src="./cards/${n}.jpg" alt="${escapeHtml(t('game.pictureAlt', { id }))}" /></div>`
}

function cardBack() {
  return `<div class="card-face card-back" aria-hidden="true"></div>`
}

function roomBarHtml() {
  if (screen !== 'room') return ''
  return `<div class="room-bar"><button type="button" id="leave-room" class="secondary">${escapeHtml(t('room.leave'))}</button></div>`
}

function playersHtml(players) {
  const host = room?.hostId === me.id
  return `<div class="players">${players.map((player) => `<span class="player-chip">${escapeHtml(player.name)}${player.id === room.hostId ? ` · ${escapeHtml(t('room.host'))}` : ''}${host && player.id !== me.id ? `<button type="button" class="secondary" data-kick="${escapeHtml(player.id)}" data-name="${escapeHtml(player.name)}">${escapeHtml(t('room.kick'))}</button>` : ''}</span>`).join('')}</div>`
}

function confirmHtml() {
  if (!confirmAsk) return ''
  const kick = confirmAsk.kind === 'kick'
  return `<div class="confirm-overlay"><div class="panel stack confirm-card"><p>${escapeHtml(kick ? t('room.kickConfirm', { name: confirmAsk.name }) : t('room.leaveConfirm'))}</p>${kick ? `<label><input id="kick-ban" type="checkbox"${confirmAsk.ban ? ' checked' : ''} /> ${escapeHtml(t('room.kickBan'))}</label>` : ''}<div class="row"><button type="button" id="confirm-yes">${escapeHtml(t('room.confirm'))}</button><button type="button" id="confirm-no" class="secondary">${escapeHtml(t('room.cancel'))}</button></div></div></div>`
}

function lockSpectator() {
  const state = viewState()
  if (!room?.gameId || !state || state.order?.includes(me.id)) return
  app.querySelectorAll('button, input, select, textarea').forEach((el) => {
    if (el.id === 'leave-room' || el.id === 'leave' || el.id === 'confirm-yes' || el.id === 'confirm-no' || el.id === 'kick-ban' || el.dataset.kick != null) return
    el.disabled = true
  })
}

function footer() {
  return `<footer>${escapeHtml(t('footer.text'))} <a href="./licenses/NOTICES.md">${escapeHtml(t('footer.credits'))}</a></footer>`
}

function bind() {
  document.querySelectorAll('[data-lang]').forEach((button) => button.addEventListener('click', () => {
    setLang(button.dataset.lang)
    homeError = homeError ? knownError(homeError) : ''
    bootError = bootError ? knownError(bootError) : ''
    roomError = roomError ? knownError(roomError) : ''
    render(true)
  }))
  document.querySelector('#name')?.addEventListener('change', (event) => {
    me.name = event.target.value.trim()
    storedSet('party-name', me.name)
  })
  document.querySelector('#create')?.addEventListener('click', createRoom)
  document.querySelector('#join')?.addEventListener('click', joinRoom)
  document.querySelector('#join-scan')?.addEventListener('click', joinFromScan)
  document.querySelectorAll('[data-game]').forEach((button) => button.addEventListener('click', () => begin(button.dataset.game)))
  document.querySelector('#leave')?.addEventListener('click', leaveGame)
  document.querySelector('#leave-room')?.addEventListener('click', () => {
    confirmAsk = { kind: 'leave' }
    render(true)
  })
  document.querySelectorAll('[data-kick]').forEach((button) => button.addEventListener('click', () => {
    confirmAsk = { kind: 'kick', playerId: button.dataset.kick, name: button.dataset.name, ban: false }
    render(true)
  }))
  document.querySelector('#kick-ban')?.addEventListener('change', (event) => {
    if (confirmAsk?.kind === 'kick') confirmAsk.ban = event.target.checked
  })
  document.querySelector('#confirm-no')?.addEventListener('click', () => {
    confirmAsk = null
    render(true)
  })
  document.querySelector('#confirm-yes')?.addEventListener('click', confirmAction)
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
  const name = value('#name') || t('game.player')
  const password = value('#password')
  me.name = name
  storedSet('party-name', name)
  homeError = ''
  if (!password) {
    homeError = t('home.needPassword')
    render(true)
    return
  }
  if (!me.id) {
    homeError = t('home.stillConnecting')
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
    scores: { [me.id]: 0 },
    starterId: me.id,
    banned: {},
    updatedAt: Date.now(),
    createdAt: Date.now(),
    underfilledSince: Date.now()
  }
  try {
    await backend.expireRooms?.()
    await backend.createRoom(next, password)
  } catch (error) {
    homeError = t('home.createFailed')
    render(true)
    return
  }
  rememberRoom(id)
  screen = 'room'
  room = next
  enterRoom(id)
  render(true)
}

async function joinRoom() {
  const code = value('#code').trim().toUpperCase()
  const name = value('#name') || t('game.player')
  me.name = name
  storedSet('party-name', name)
  rememberRoom(code)
  screen = 'room'
  enterRoom(code)
  render(true)
}

async function joinFromScan() {
  if (!me.id) return
  const name = value('#name').trim() || t('game.player')
  me.name = name
  storedSet('party-name', name)
  const code = roomFromLocation()
  if (!code) return
  screen = 'room'
  if (!room) enterRoom(code)
  else maybeJoin()
  render(true)
}

async function begin(gameId) {
  if (room.hostId !== me.id) return
  ensureSession(room)
  const seated = playerList(room)
  const game = GAMES.find((item) => item.id === gameId)
  if (!game || seated.length < game.min || seated.length > game.max || seated.length < 3) return
  const players = rotatePlayers(seated, room.starterId)
  await publishState(startGame(gameId, players))
}

function homePageUrl() {
  const path = String(location.pathname || '/').replace(/\/index\.html$/, '/').replace(/\/?$/, '/')
  const params = new URLSearchParams(location.search || '')
  params.delete('room')
  const search = params.toString()
  return `${path}${search ? `?${search}` : ''}`
}

function goHome(message = '') {
  leavingRoom = false
  seatedOnce = false
  askedJoin = ''
  confirmAsk = null
  roomError = ''
  clearWatch()
  room = null
  mine = null
  secret = null
  screen = 'home'
  homeError = message
  storedSet('party-room', '')
  try {
    const next = homePageUrl()
    const current = `${location.pathname}${location.search}${location.hash}`
    if (next !== current) history.replaceState(null, '', next)
  } catch {
    // Keep the current address if the browser blocks URL rewriting.
  }
  render(true)
}

function handleRemoved(next) {
  const banned = Boolean(next?.banned?.[me.id])
  goHome(banned ? t('room.banned') : t('room.kicked'))
}

async function confirmAction() {
  if (!confirmAsk) return
  if (confirmAsk.kind === 'leave') {
    confirmAsk = null
    await leaveRoom()
    return
  }
  if (confirmAsk.kind === 'kick') {
    const playerId = confirmAsk.playerId
    const ban = Boolean(document.querySelector('#kick-ban')?.checked || confirmAsk.ban)
    confirmAsk = null
    await removePlayer(playerId, ban)
    render(true)
  }
}

async function leaveRoom() {
  leavingRoom = true
  const current = room
  const myId = me.id
  try {
    if (current && myId && current.players?.[myId]) {
      const others = playerList(current).filter((player) => player.id !== myId)
      if (current.hostId === myId && others.length) {
        current.hostId = others[0].id
        current.hostSeenAt = Date.now()
        beginRoomWrite()
        try {
          await backend.writeRoom(current)
        } finally {
          endRoomWrite()
        }
      }
      if (others.length) {
        await backend.addIntent(current.id, {
          id: uid(),
          playerId: myId,
          action: { type: 'LEAVE' },
          at: Date.now()
        })
        for (let attempt = 0; attempt < 12; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 250))
          const latest = backend.readRoom ? await backend.readRoom(current.id) : room
          if (latest && !latest.players?.[myId]) break
        }
      } else {
        delete current.players[myId]
        try {
          await backend.writeRoom(current)
        } catch {
          // A lone host can leave even if the room write is blocked.
        }
      }
    }
  } catch {
    // Return home even if the leave write fails.
  }
  goHome()
}

async function removePlayer(playerId, ban = false) {
  if (!room || room.hostId !== me.id || !playerId || playerId === me.id) return
  if (!room.players?.[playerId] && !(ban && room.banned?.[playerId])) return
  if (room.players?.[playerId]) delete room.players[playerId]
  if (ban) room.banned = { ...(room.banned || {}), [playerId]: true }
  if (room.scores) delete room.scores[playerId]
  if (room.starterId === playerId) room.starterId = playerList(room)[0]?.id || room.hostId
  ensureSession(room)
  if (room.gameId && secret?.state) {
    const state = dropPlayer(secret.state, playerId)
    if (playerList(room).length < 3 || (state.order && state.order.length < 3)) {
      await endGameToLobby()
      return
    }
    await publishState(state)
    return
  }
  beginRoomWrite()
  try {
    await backend.writeRoom(room)
  } finally {
    endRoomWrite()
  }
}

async function endGameToLobby() {
  room.starterId = nextStarterId(playerList(room), room.starterId)
  room.gameId = null
  room.statePublic = null
  secret = { state: null }
  beginRoomWrite()
  try {
    await backend.writeSecret(room.id, secret)
    await backend.writeRoom(room)
  } finally {
    endRoomWrite()
  }
}

async function leaveGame() {
  if (room.hostId !== me.id || !room.gameId) return
  ensureSession(room)
  const state = secret?.state
  if (state?.phase === 'done') {
    room.scores = addSessionScores(room.scores, sessionPoints(state), playerList(room))
  }
  room.starterId = nextStarterId(playerList(room), room.starterId)
  room.gameId = null
  room.statePublic = null
  secret = { state: null }
  beginRoomWrite()
  try {
    await backend.writeSecret(room.id, secret)
    await backend.writeRoom(room)
  } finally {
    endRoomWrite()
  }
}

async function act(action) {
  if (!room?.gameId) return
  if (!viewState()?.order?.includes(me.id)) return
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
    const asked = handCard?.color === 'wild' ? prompt(t('uno.colorPrompt'), t('uno.red')) : undefined
    const color = handCard?.color === 'wild' ? (parseUnoColor(asked) || asked) : undefined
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

window.__partyTest = { startGame, reduceGame, dropPlayer, gamesForCount, splitState, mergeView }
