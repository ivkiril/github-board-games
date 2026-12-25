import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanRoomCode, roomCodeFromLocation, roomJoinUrl, roomPageUrl } from '../src/room-url.js'

test('reads a room code from hash, query, or both', () => {
  assert.equal(roomCodeFromLocation({ search: '', hash: '#room-MBPD', pathname: '/github-board-games/' }), 'MBPD')
  assert.equal(roomCodeFromLocation({ search: '?room=MBPD', hash: '', pathname: '/github-board-games/' }), 'MBPD')
  assert.equal(roomCodeFromLocation({ search: '?room=mbpd', hash: '#room-MBPD', pathname: '/github-board-games/' }), 'MBPD')
  assert.equal(roomCodeFromLocation({ search: '?p=%2Froom-MBPD', hash: '', pathname: '/github-board-games/' }), 'MBPD')
})

test('canonical room links use one hash and drop the query room', () => {
  const loc = {
    origin: 'https://ivkiril.github.io',
    pathname: '/github-board-games/',
    search: '?room=MBPD&p=cal',
    hash: '#room-MBPD'
  }
  assert.equal(roomPageUrl(loc, 'MBPD'), '/github-board-games/?p=cal#room-MBPD')
  assert.equal(roomJoinUrl(loc, 'MBPD'), 'https://ivkiril.github.io/github-board-games/?p=cal#room-MBPD')
  assert.equal(cleanRoomCode('mbpd!'), 'MBPD')
})
