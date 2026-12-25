export function cleanRoomCode(value) {
  const cleaned = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return cleaned.length >= 4 ? cleaned.slice(0, 4) : ''
}

export function roomCodeFromLocation(loc = globalThis.location) {
  if (!loc) return ''
  const params = new URLSearchParams(loc.search || '')
  const queryRoom = cleanRoomCode(params.get('room'))
  if (queryRoom) return queryRoom
  const hashMatch = String(loc.hash || '').match(/room-([A-Za-z0-9]{4})/i)
  if (hashMatch) return hashMatch[1].toUpperCase()
  const path = `${params.get('p') || ''} ${loc.pathname || ''}`
  const pathMatch = path.match(/room-([A-Za-z0-9]{4})/i)
  return pathMatch ? pathMatch[1].toUpperCase() : ''
}

export function roomPageUrl(loc, code) {
  const room = cleanRoomCode(code)
  const path = String(loc?.pathname || '/').replace(/\/index\.html$/, '/').replace(/\/?$/, '/')
  const params = new URLSearchParams(loc?.search || '')
  params.delete('room')
  const search = params.toString()
  return `${path}${search ? `?${search}` : ''}#room-${room}`
}

export function roomJoinUrl(loc, code) {
  const origin = loc?.origin || ''
  return `${origin}${roomPageUrl(loc, code)}`
}
