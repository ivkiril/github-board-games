const SKIES = ['#7ec8e3', '#f7b267', '#2b2d42', '#90e0ef', '#cdb4db', '#ffddd2', '#1d3557', '#ffe5ec', '#bde0fe', '#f4a261']
const GROUNDS = ['#2d6a4f', '#bc6c25', '#6c757d', '#40916c', '#e9c46a', '#52796f', '#9b2226', '#386641']
const INKS = ['#1b1b1b', '#3d2b1f', '#14213d', '#4a1942', '#1d3557']

function sun(x, y, r, fill) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><g stroke="${fill}" stroke-width="2">${[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const rad = (deg * Math.PI) / 180
    return `<line x1="${x + Math.cos(rad) * (r + 3)}" y1="${y + Math.sin(rad) * (r + 3)}" x2="${x + Math.cos(rad) * (r + 9)}" y2="${y + Math.sin(rad) * (r + 9)}"/>`
  }).join('')}</g>`
}

function moon(x, y, r) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#f8f4d8"/><circle cx="${x + 4}" cy="${y - 2}" r="${r - 2}" fill="#2b2d42"/>`
}

function cloud(x, y, s) {
  return `<g fill="#f8f9fa" opacity="0.9"><ellipse cx="${x}" cy="${y}" rx="${16 * s}" ry="${8 * s}"/><ellipse cx="${x + 10 * s}" cy="${y - 4 * s}" rx="${10 * s}" ry="${7 * s}"/><ellipse cx="${x - 10 * s}" cy="${y - 2 * s}" rx="${9 * s}" ry="${6 * s}"/></g>`
}

function hill(x, y, w, h, fill) {
  return `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}"/>`
}

function tree(x, y, s, leaf, trunk) {
  return `<rect x="${x - 2 * s}" y="${y - 16 * s}" width="${4 * s}" height="${16 * s}" fill="${trunk}"/><circle cx="${x}" cy="${y - 22 * s}" r="${10 * s}" fill="${leaf}"/><circle cx="${x - 7 * s}" cy="${y - 16 * s}" r="${7 * s}" fill="${leaf}"/><circle cx="${x + 7 * s}" cy="${y - 16 * s}" r="${7 * s}" fill="${leaf}"/>`
}

function pine(x, y, s, fill) {
  return `<polygon points="${x},${y - 34 * s} ${x - 12 * s},${y - 8 * s} ${x + 12 * s},${y - 8 * s}" fill="${fill}"/><polygon points="${x},${y - 24 * s} ${x - 14 * s},${y} ${x + 14 * s},${y}" fill="${fill}"/><rect x="${x - 2 * s}" y="${y}" width="${4 * s}" height="${8 * s}" fill="#6f4e37"/>`
}

function house(x, y, s, wall, roof) {
  return `<rect x="${x}" y="${y - 18 * s}" width="${28 * s}" height="${18 * s}" fill="${wall}"/><polygon points="${x - 3 * s},${y - 18 * s} ${x + 14 * s},${y - 32 * s} ${x + 31 * s},${y - 18 * s}" fill="${roof}"/><rect x="${x + 11 * s}" y="${y - 10 * s}" width="${6 * s}" height="${10 * s}" fill="#3d2b1f"/><rect x="${x + 4 * s}" y="${y - 14 * s}" width="${5 * s}" height="${5 * s}" fill="#caf0f8"/>`
}

function boat(x, y, s, fill) {
  return `<polygon points="${x},${y} ${x + 28 * s},${y} ${x + 22 * s},${y + 8 * s} ${x + 6 * s},${y + 8 * s}" fill="${fill}"/><polygon points="${x + 14 * s},${y} ${x + 14 * s},${y - 18 * s} ${x + 26 * s},${y - 4 * s}" fill="#f8f9fa"/>`
}

function bird(x, y, s, fill) {
  return `<path d="M${x} ${y} q ${6 * s} ${-8 * s} ${12 * s} 0 q ${6 * s} ${-8 * s} ${12 * s} 0" fill="none" stroke="${fill}" stroke-width="${2 * s}"/>`
}

function flower(x, y, s, petal) {
  return `<rect x="${x - 1}" y="${y}" width="2" height="${12 * s}" fill="#2d6a4f"/><circle cx="${x}" cy="${y}" r="${4 * s}" fill="${petal}"/><circle cx="${x}" cy="${y}" r="${1.6 * s}" fill="#ffe066"/>`
}

function person(x, y, s, fill) {
  return `<circle cx="${x}" cy="${y - 16 * s}" r="${4 * s}" fill="${fill}"/><rect x="${x - 3 * s}" y="${y - 12 * s}" width="${6 * s}" height="${10 * s}" fill="${fill}"/><rect x="${x - 5 * s}" y="${y - 2 * s}" width="${3 * s}" height="${8 * s}" fill="${fill}"/><rect x="${x + 2 * s}" y="${y - 2 * s}" width="${3 * s}" height="${8 * s}" fill="${fill}"/>`
}

function fish(x, y, s, fill) {
  return `<ellipse cx="${x}" cy="${y}" rx="${10 * s}" ry="${5 * s}" fill="${fill}"/><polygon points="${x - 10 * s},${y} ${x - 16 * s},${y - 5 * s} ${x - 16 * s},${y + 5 * s}" fill="${fill}"/>`
}

function mushroom(x, y, s, cap) {
  return `<rect x="${x - 2 * s}" y="${y - 8 * s}" width="${4 * s}" height="${8 * s}" fill="#f8f1e3"/><ellipse cx="${x}" cy="${y - 8 * s}" rx="${8 * s}" ry="${5 * s}" fill="${cap}"/>`
}

function balloon(x, y, s, fill) {
  return `<ellipse cx="${x}" cy="${y}" rx="${7 * s}" ry="${9 * s}" fill="${fill}"/><line x1="${x}" y1="${y + 9 * s}" x2="${x}" y2="${y + 22 * s}" stroke="#333" stroke-width="1"/>`
}

function star(x, y, s) {
  return `<polygon points="${x},${y - 5 * s} ${x + 1.5 * s},${y - 1.5 * s} ${x + 5 * s},${y - 1.5 * s} ${x + 2 * s},${y + 1 * s} ${x + 3.5 * s},${y + 5 * s} ${x},${y + 2.5 * s} ${x - 3.5 * s},${y + 5 * s} ${x - 2 * s},${y + 1 * s} ${x - 5 * s},${y - 1.5 * s} ${x - 1.5 * s},${y - 1.5 * s}" fill="#ffe066"/>`
}

function river(fill) {
  return `<path d="M0 78 C 30 70, 50 90, 80 78 S 130 68, 160 80 L160 110 L0 110 Z" fill="${fill}"/>`
}

const LEFT = [
  (n) => tree(28, 86, 1 + (n % 3) * 0.15, '#2d6a4f', '#6f4e37'),
  (n) => pine(30, 84, 1 + (n % 2) * 0.2, '#1b4332'),
  (n) => house(16, 88, 0.9 + (n % 3) * 0.08, '#f4e1c1', '#9b2226'),
  (n) => person(32, 90, 1.1, INKS[n % INKS.length]),
  (n) => mushroom(30, 92, 1.2, n % 2 ? '#e63946' : '#f4a261'),
  (n) => flower(26, 78, 1.3, '#ff5d8f') + flower(38, 82, 1, '#ffb703'),
  (n) => boat(18, 86, 1, '#6f4e37'),
  (n) => hill(36, 92, 28, 16, '#52796f')
]

const RIGHT = [
  (n) => tree(124, 88, 1.1, '#40916c', '#7f5539'),
  (n) => pine(128, 86, 1.15, '#081c15'),
  (n) => house(108, 90, 0.85, '#dbe7f0', '#1d3557'),
  (n) => person(126, 92, 1, '#5c4d7a'),
  (n) => balloon(128, 42, 1, n % 2 ? '#ef476f' : '#8ecae6'),
  (n) => bird(108, 36, 1, '#1b1b1b') + bird(124, 48, 0.8, '#1b1b1b'),
  (n) => fish(124, 92, 1, '#4cc9f0'),
  (n) => hill(120, 94, 30, 14, '#386641')
]

const SKYBITS = [
  (n, night) => night ? moon(128, 24, 10) : sun(128, 24, 10, '#ffb703'),
  (n) => cloud(40, 24, 1) + cloud(78, 18, 0.8),
  (n, night) => night ? star(24, 18, 1) + star(48, 28, 0.8) + star(70, 16, 1.1) : sun(30, 22, 8, '#ffe066'),
  (n) => bird(50, 28, 1, '#222') + cloud(100, 22, 0.7),
  (n, night) => night ? star(110, 20, 1) + moon(36, 22, 9) : cloud(60, 20, 1.1),
  (n) => balloon(40, 36, 0.9, '#fb8500') + balloon(58, 30, 0.7, '#219ebc')
]

export function cardSvg(id) {
  const n = Number(id) || 1
  const night = n % 5 === 0
  const sky = night ? '#1d3557' : SKIES[n % SKIES.length]
  const ground = GROUNDS[(n * 3) % GROUNDS.length]
  const water = n % 7 === 0
  const left = LEFT[n % LEFT.length](n)
  const right = RIGHT[Math.floor(n / 3) % RIGHT.length](n)
  const skybit = SKYBITS[Math.floor(n / 2) % SKYBITS.length](n, night)
  const extra = n % 4 === 0 ? flower(80, 80, 1.1, '#e63946') : n % 4 === 1 ? mushroom(82, 94, 1, '#9b2226') : n % 4 === 2 ? person(80, 94, 0.9, INKS[n % INKS.length]) : hill(80, 96, 22, 10, '#74c69d')
  return `<svg class="card-art" viewBox="0 0 160 110" role="img" aria-label="Picture ${n}" xmlns="http://www.w3.org/2000/svg">
    <rect width="160" height="110" fill="${sky}"/>
    ${skybit}
    ${water ? river('#4ea8de') : `<rect y="78" width="160" height="32" fill="${ground}"/>`}
    ${left}${right}${extra}
  </svg>`
}
