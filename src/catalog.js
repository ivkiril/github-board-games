export const GAMES = [
  { id: 'dixit', name: 'Picture Clues', min: 3, max: 10, blurb: 'Storyteller gives a clue. Everyone else plays a matching picture.' },
  { id: 'spyfall', name: 'Spyfall', min: 3, max: 10, blurb: 'Find the spy. One short round, about 6 minutes.' },
  { id: 'wavelength', name: 'Wavelength', min: 3, max: 10, blurb: 'Give a clue on a spectrum. The table guesses the hidden target.' },
  { id: 'take5', name: 'Take 5', min: 3, max: 10, blurb: 'Play a card into a row. Avoid taking the pile.' },
  { id: 'uno', name: 'Color Shed', min: 3, max: 10, blurb: 'Match color or number. First player out wins the short round.' },
  { id: 'cah', name: 'Cards Against', min: 3, max: 10, blurb: 'Fill the blank. The judge picks a winner. Short set of rounds.' },
  { id: 'skribbl', name: 'Draw and Guess', min: 3, max: 10, blurb: 'One player draws. Everyone else races to guess.' },
  { id: 'drawphone', name: 'Drawing Telephone', min: 3, max: 10, blurb: 'Write, draw, guess, and pass it around the table.' },
  { id: 'justone', name: 'Just One', min: 3, max: 7, blurb: 'Give a one-word clue. Duplicate clues cancel.' },
  { id: 'codenames', name: 'Codenames', min: 4, max: 8, blurb: 'Spymasters clue. Teams race to find their words.' },
  { id: 'herd', name: 'Herd Mentality', min: 4, max: 10, blurb: 'Write the answer you think most people will write.' }
]

export function gamesForCount(count) {
  return GAMES.filter((game) => count >= game.min && count <= game.max)
}
