import { t } from './i18n.js'

export const GAMES = [
  { id: 'dixit', min: 3, max: 10 },
  { id: 'spyfall', min: 3, max: 10 },
  { id: 'wavelength', min: 3, max: 10 },
  { id: 'take5', min: 3, max: 10 },
  { id: 'uno', min: 3, max: 10 },
  { id: 'cah', min: 3, max: 10 },
  { id: 'skribbl', min: 3, max: 10 },
  { id: 'drawphone', min: 3, max: 10 },
  { id: 'justone', min: 3, max: 7 },
  { id: 'codenames', min: 3, max: 10 },
  { id: 'herd', min: 3, max: 10 }
]

export function gameName(id) {
  return t(`game.${id}.name`)
}

export function gameBlurb(id) {
  return t(`game.${id}.blurb`)
}

export function gamesForCount(count) {
  return GAMES.filter((game) => count >= game.min && count <= game.max)
}

export function rulesFor(id) {
  return t(`game.${id}.rules`)
}
