export const GAMES = [
  {
    id: 'dixit',
    name: 'Picture Clues',
    min: 3,
    max: 10,
    blurb: 'Storyteller gives a clue. Everyone else plays a matching picture.',
    rules: 'Picture Clues. One player is the storyteller. The storyteller chooses a picture from their hand and gives a clue for it. Each other player chooses one picture from their hand. The chosen pictures are shown together. Each other player votes for the picture they think is the storyteller\'s. A player cannot vote for their own picture. If every other player votes for the storyteller\'s picture, or if none of them do, the storyteller scores 0 and each other player scores 2. Otherwise the storyteller scores 3, and each player who voted for the storyteller\'s picture scores 3. Each other player also scores 1 point for each vote their picture received. The next player becomes the storyteller. The game lasts 3 rounds. The highest score wins.'
  },
  {
    id: 'spyfall',
    name: 'Spyfall',
    min: 3,
    max: 10,
    blurb: 'Find the spy. One short round, about 6 minutes.',
    rules: 'Spyfall. One player is the spy. Every other player is told the same location and a role at that location. The spy is told neither. The round lasts 6 minutes. Players may ask each other questions about the place. The location may not be named. Any player may ask a question. The site does not set a speaking order. A player may accuse another player of being the spy. The accused player does not vote. If more than half of the other players vote yes, the round ends. If the accused player was the spy, the other players win. If not, the spy wins. Before the round ends, the spy may name a location. A correct name wins for the spy. A wrong name wins for the other players. If time runs out and the spy has not been identified, the spy wins.'
  },
  {
    id: 'wavelength',
    name: 'Wavelength',
    min: 3,
    max: 10,
    blurb: 'Give a clue on a spectrum. The table guesses the hidden target.',
    rules: 'Wavelength. One player is the psychic. The psychic sees a mark on a scale between two words. The psychic gives a clue. Each other player locks one guess for where the mark is. A guess within 5 of the mark scores 4, within 12 scores 3, within 20 scores 2, and otherwise scores 0. The psychic scores 1 if any guess scores 3 or 4. The next player becomes the psychic. The game lasts 3 rounds. The highest score wins.'
  },
  {
    id: 'take5',
    name: 'Take 5',
    min: 3,
    max: 10,
    blurb: 'Play a card into a row. Avoid taking the pile.',
    rules: 'Take 5. Each player has 10 cards, numbered 1 to 104. There are 4 rows, each starting with one card. Each turn, every player plays one card. The cards are placed from lowest to highest. A card is added to the row whose last card is the highest number still lower than the played card. If that row already has 5 cards, the player takes those 5 cards, and the played card becomes the only card in that row. If the played card is lower than the last card of every row, the player chooses a row, takes its cards, and places the played card as the only card in that row. Taken cards score penalty points: 1 for most cards, 2 for multiples of 5, 3 for multiples of 10, 5 for multiples of 11, and 7 for 55. The round ends after 10 turns. The lowest penalty score wins.'
  },
  {
    id: 'uno',
    name: 'Color Shed',
    min: 3,
    max: 10,
    blurb: 'Match color or number. First player out wins the short round.',
    rules: 'Color Shed. On your turn, play one card that matches the top card by color or by number. A skip card skips the next player. A reverse card reverses the turn order. A draw-2 card makes the next player draw 2 cards and lose their turn. A wild card lets you choose the next color. A wild draw-4 card lets you choose the next color, and the next player draws 4 cards and loses their turn. If you have no legal card, draw one card. The first player with no cards left wins.'
  },
  {
    id: 'cah',
    name: 'Cards Against',
    min: 3,
    max: 10,
    blurb: 'Fill the blank. The judge picks a winner. Short set of rounds.',
    rules: 'Cards Against. One player is the judge. Each other player plays one answer card for the prompt. The judge chooses one of those answers. The player who played it scores 1. The next player becomes the judge. The game lasts a short set of rounds. The highest score wins.'
  },
  {
    id: 'skribbl',
    name: 'Draw and Guess',
    min: 3,
    max: 10,
    blurb: 'One player draws. Everyone else races to guess.',
    rules: 'Draw and Guess. One player draws a secret word. The other players guess the word. A correct guess scores points, and a faster guess scores more. The drawer scores 1 for each correct guess. Each player draws once. The highest score wins.'
  },
  {
    id: 'drawphone',
    name: 'Drawing Telephone',
    min: 3,
    max: 10,
    blurb: 'Write, draw, guess, and pass it around the table.',
    rules: 'Drawing Telephone. Each player starts with a short prompt and draws it. The next player writes what the drawing shows. The next player draws that description. Turns alternate between drawing and guessing for a few steps. At the end, each chain is shown in order.'
  },
  {
    id: 'justone',
    name: 'Just One',
    min: 3,
    max: 7,
    blurb: 'Give a one-word clue. Duplicate clues cancel.',
    rules: 'Just One. One player is the guesser and does not see the secret word. Each other player writes one clue. If the same clue is written more than once, those clues are removed. The guesser sees the remaining clues and makes one guess. A correct guess scores 1. The next player becomes the guesser. The game lasts 5 words.'
  },
  {
    id: 'codenames',
    name: 'Codenames',
    min: 4,
    max: 8,
    blurb: 'Spymasters clue. Teams race to find their words.',
    rules: 'Codenames. Players are split into a red team and a blue team. Each team has a spymaster who can see which words belong to red, blue, neither team, or the assassin. The spymaster gives one word and a number. Teammates may guess up to that number of words, plus one. Guessing a word that is not their team\'s ends the turn. Guessing the assassin loses the game immediately. The first team to reveal all of its words wins.'
  },
  {
    id: 'herd',
    name: 'Herd Mentality',
    min: 4,
    max: 10,
    blurb: 'Write the answer you think most people will write.',
    rules: 'Herd Mentality. Each player writes an answer to the question. Answers that match are grouped. A player whose answer is not in the largest matching group receives a cow. The game ends when a player reaches 3 cows, or after 5 questions. The fewest cows wins.'
  }
]

export function gamesForCount(count) {
  return GAMES.filter((game) => count >= game.min && count <= game.max)
}

export function rulesFor(id) {
  return GAMES.find((game) => game.id === id)?.rules || ''
}
