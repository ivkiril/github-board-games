import bgContent from './data/bg-content.json' with { type: 'json' }
import { normalizeAnswer } from './util.js'

const STORAGE_KEY = 'party-lang'
const LANGS = ['en', 'bg']

const UI = {
  en: {
    'app.title': 'Phone Party Games',
    'app.bootFailed': 'The page failed to load.',
    'app.signInFailed': 'The page could not sign in.',
    'home.title': 'Phone party',
    'home.lead': 'Open the same room on 3–10 phones. Pick a short game once everyone is in.',
    'home.language': 'Language',
    'home.langEn': 'English',
    'home.langBg': 'Български',
    'home.name': 'Your name',
    'home.password': 'Room password',
    'home.create': 'Create a room',
    'home.code': 'Room code',
    'home.join': 'Join',
    'home.localHint': 'Local rooms work across tabs on this device until live config is added.',
    'home.liveHint': 'Live rooms sync across phones.',
    'home.connecting': 'Connecting…',
    'home.needPassword': 'Enter the room password.',
    'home.stillConnecting': 'Still connecting. Try again in a moment.',
    'home.createFailed': 'Could not create a room. Check the password.',
    'room.looking': 'Looking for that room… If it does not appear, check the code and your name.',
    'room.title': 'Room {code}',
    'room.share': '{count} here. Scan the QR code or open the link, then join with the room code. The host starts when the count fits a game.',
    'room.scan': 'Scan this code to join the room.',
    'room.qrAlt': 'QR code to join this room',
    'room.code': 'Room code: {code}',
    'room.host': 'host',
    'room.start': 'Start {name}',
    'room.needPlayers': 'Need 3–10 people for a game.',
    'room.leaderboard': 'Leaderboard',
    'room.score': '{name}: {score}',
    'room.startsNext': '{name} starts the next game.',
    'room.leave': 'Leave room',
    'room.leaveConfirm': 'Leave this room and return to the homepage?',
    'room.kick': 'Kick',
    'room.kickConfirm': 'Remove {name} from the room?',
    'room.kickBan': 'Also ban this player from the room',
    'room.confirm': 'Confirm',
    'room.cancel': 'Cancel',
    'room.kicked': 'You were removed from the room.',
    'room.banned': 'You are banned from this room.',
    'room.expired': 'This room has ended.',
    'room.spectating': 'You are watching until the next game starts.',
    'game.back': 'Back to lobby',
    'game.loading': 'Loading the table…',
    'game.unknown': 'Unknown game.',
    'game.waiting': 'Waiting for {names}.',
    'game.player': 'Player',
    'game.pictureAlt': 'Picture {id}',
    'dixit.title': 'Picture clues · round {round}/3',
    'dixit.storyteller': 'Storyteller: {name}.',
    'dixit.clue': 'Clue: {clue}',
    'dixit.waitClue': 'Waiting for a clue.',
    'dixit.cluePlaceholder': 'Clue',
    'dixit.next': 'Next round',
    'dixit.over': 'Short game over.',
    'dixit.yourCards': 'Your cards',
    'dixit.table': 'On the table',
    'dixit.tableEmpty': 'No pictures on the table yet.',
    'dixit.pickHand': 'Choose a picture from your cards.',
    'dixit.pickTable': 'Choose the storyteller\'s picture from the table.',
    'spy.title': 'Spyfall',
    'spy.youAreSpy': 'You are the spy.',
    'spy.locations': 'Locations',
    'spy.guessLocation': 'Guess location',
    'spy.accuses': '{by} accuses {target}.',
    'spy.yes': 'Yes',
    'spy.no': 'No',
    'spy.spyWins': 'The spy wins.',
    'spy.tableWins': 'The table wins.',
    'spy.result': 'Location: {location}. Spy: {spy}.',
    'wave.title': 'Wavelength · round {round}/3',
    'wave.targetTitle': 'Target {n}',
    'wave.mark': 'Mark: {n}',
    'wave.hidden': 'The mark is hidden.',
    'wave.cluePlaceholder': 'Clue',
    'wave.giveClue': 'Give clue',
    'wave.clue': 'Clue: {clue}',
    'wave.guessReadout': 'Guess: {n} out of 100',
    'wave.guessBefore': 'Guess:',
    'wave.guessAfter': 'out of 100',
    'wave.lockGuess': 'Lock guess',
    'wave.reveal': 'Target {target}. {guesses}.',
    'wave.guessed': '{name} guessed {value} ({points})',
    'wave.next': 'Next',
    'wave.done': 'Three short rounds done.',
    'wave.locked': 'Your guess is locked.',
    'take.title': 'Take 5 · one round',
    'take.bulls': '{name}: {count} bulls',
    'take.row': 'Row {n}: {cards}',
    'take.noFit': 'No row fits {card}. Take a row.',
    'take.rowBtn': 'Row {n}',
    'take.done': 'Lowest bulls wins the short round.',
    'uno.title': 'Color shed',
    'uno.turn': 'Turn: {name}. Color: {color}.',
    'uno.draw': 'Draw',
    'uno.out': '{name} is out.',
    'uno.colorPrompt': 'Color: red, yellow, green, or blue',
    'uno.red': 'red',
    'uno.yellow': 'yellow',
    'uno.green': 'green',
    'uno.blue': 'blue',
    'cah.title': 'Cards against · round {round}/{max}',
    'cah.judge': 'Judge: {name}',
    'cah.winning': 'Winning card: {card}',
    'cah.next': 'Next',
    'cah.done': 'Short set finished.',
    'draw.title': 'Draw and guess',
    'draw.drawing': '{name} is drawing.',
    'draw.word': 'Word: {word}',
    'draw.startsWith': 'Word starts with {letter}',
    'draw.undo': 'Undo',
    'draw.nextDrawer': 'Next drawer',
    'draw.already': 'You already guessed the word.',
    'draw.guessPlaceholder': 'Guess',
    'draw.guess': 'Guess',
    'draw.done': 'Everyone drew once.',
    'phone.title': 'Drawing telephone',
    'phone.step': 'Drawing telephone · step {step}',
    'phone.sent': 'You already sent this step.',
    'phone.passDrawing': 'Pass drawing',
    'phone.guessDrawing': 'Guess the drawing.',
    'phone.passGuess': 'Pass guess',
    'just.title': 'Just One',
    'just.guesser': 'Guesser: {name}. Score {score}/5.',
    'just.oneWord': 'One word',
    'just.sendClue': 'Send clue',
    'just.lookAway': 'Look away while the others write clues.',
    'just.cancelled': 'Every clue cancelled.',
    'just.guess': 'Guess',
    'just.clues': 'Clues: {clues}',
    'just.reveal': 'Word: {word}. Guess: {guess}.',
    'just.next': 'Next word',
    'just.done': 'Short word list finished.',
    'code.title': 'Codenames · {team}',
    'code.left': 'Red left {red}. Blue left {blue}.',
    'code.clue': 'Clue {word} {count}',
    'code.cluePlaceholder': 'Clue',
    'code.giveClue': 'Give clue',
    'code.endGuessing': 'End guessing',
    'code.wins': '{winner} wins.',
    'code.spymasters': 'Spymasters: {red} / {blue}',
    'code.red': 'red',
    'code.blue': 'blue',
    'herd.title': 'Herd mentality',
    'herd.cows': '{name}: {count} cows',
    'herd.answerPlaceholder': 'Your answer',
    'herd.lock': 'Lock answer',
    'herd.next': 'Next',
    'herd.done': 'Fewest cows wins the short game.',
    'footer.text': 'Unofficial fan rules. Picture cards are free-to-use photographs, not Dixit art. Cards Against Humanity text is CC BY-NC-SA. This site is non-commercial.',
    'footer.credits': 'Credits',
    'game.dixit.name': 'Picture Clues',
    'game.dixit.blurb': 'Storyteller gives a clue. Everyone else plays a matching picture.',
    'game.dixit.rules': 'Picture Clues. One player is the storyteller. The storyteller chooses a picture from their hand and gives a clue for it. Each other player chooses one picture from their hand. The chosen pictures are shown together. Each other player votes for the picture they think is the storyteller\'s. A player cannot vote for their own picture. If every other player votes for the storyteller\'s picture, or if none of them do, the storyteller scores 0 and each other player scores 2. Otherwise the storyteller scores 3, and each player who voted for the storyteller\'s picture scores 3. Each other player also scores 1 point for each vote their picture received. The next player becomes the storyteller. The game lasts 3 rounds. The highest score wins.',
    'game.spyfall.name': 'Spyfall',
    'game.spyfall.blurb': 'Find the spy. One short round, about 6 minutes.',
    'game.spyfall.rules': 'Spyfall. One player is the spy. Every other player is told the same location and a role at that location. The spy is told neither. The round lasts 6 minutes. Players may ask each other questions about the place. The location may not be named. Any player may ask a question. The site does not set a speaking order. A player may accuse another player of being the spy. The accused player does not vote. If more than half of the other players vote yes, the round ends. If the accused player was the spy, the other players win. If not, the spy wins. Before the round ends, the spy may name a location. A correct name wins for the spy. A wrong name wins for the other players. If time runs out and the spy has not been identified, the spy wins.',
    'game.wavelength.name': 'Wavelength',
    'game.wavelength.blurb': 'Give a clue on a spectrum. The table guesses the hidden target.',
    'game.wavelength.rules': 'Wavelength. One player is the psychic. The psychic sees a mark on a scale between two words. The psychic gives a clue. Each other player locks one guess for where the mark is. A guess within 5 of the mark scores 4, within 12 scores 3, within 20 scores 2, and otherwise scores 0. The psychic scores 1 if any guess scores 3 or 4. The next player becomes the psychic. The game lasts 3 rounds. The highest score wins.',
    'game.take5.name': 'Take 5',
    'game.take5.blurb': 'Play a card into a row. Avoid taking the pile.',
    'game.take5.rules': 'Take 5. Each player has 10 cards, numbered 1 to 104. There are 4 rows, each starting with one card. Each turn, every player plays one card. The cards are placed from lowest to highest. A card is added to the row whose last card is the highest number still lower than the played card. If that row already has 5 cards, the player takes those 5 cards, and the played card becomes the only card in that row. If the played card is lower than the last card of every row, the player chooses a row, takes its cards, and places the played card as the only card in that row. Taken cards score penalty points: 1 for most cards, 2 for multiples of 5, 3 for multiples of 10, 5 for multiples of 11, and 7 for 55. The round ends after 10 turns. The lowest penalty score wins.',
    'game.uno.name': 'Color Shed',
    'game.uno.blurb': 'Match color or number. First player out wins the short round.',
    'game.uno.rules': 'Color Shed. On your turn, play one card that matches the top card by color or by number. A skip card skips the next player. A reverse card reverses the turn order. A draw-2 card makes the next player draw 2 cards and lose their turn. A wild card lets you choose the next color. A wild draw-4 card lets you choose the next color, and the next player draws 4 cards and loses their turn. If you have no legal card, draw one card. The first player with no cards left wins.',
    'game.cah.name': 'Cards Against',
    'game.cah.blurb': 'Fill the blank. The judge picks a winner. Short set of rounds.',
    'game.cah.rules': 'Cards Against. One player is the judge. Each other player plays one answer card for the prompt. The judge chooses one of those answers. The player who played it scores 1. The next player becomes the judge. The game lasts a short set of rounds. The highest score wins.',
    'game.skribbl.name': 'Draw and Guess',
    'game.skribbl.blurb': 'One player draws. Everyone else races to guess.',
    'game.skribbl.rules': 'Draw and Guess. One player draws a secret word. The other players guess the word. A correct guess scores points, and a faster guess scores more. The drawer scores 1 for each correct guess. Each player draws once. The highest score wins.',
    'game.drawphone.name': 'Drawing Telephone',
    'game.drawphone.blurb': 'Write, draw, guess, and pass it around the table.',
    'game.drawphone.rules': 'Drawing Telephone. Each player starts with a short prompt and draws it. The next player writes what the drawing shows. The next player draws that description. Turns alternate between drawing and guessing for a few steps. At the end, each chain is shown in order.',
    'game.justone.name': 'Just One',
    'game.justone.blurb': 'Give a one-word clue. Duplicate clues cancel.',
    'game.justone.rules': 'Just One. One player is the guesser and does not see the secret word. Each other player writes one clue. If the same clue is written more than once, those clues are removed. The guesser sees the remaining clues and makes one guess. A correct guess scores 1. The next player becomes the guesser. The game lasts 5 words.',
    'game.codenames.name': 'Codenames',
    'game.codenames.blurb': 'Spymasters clue. Teams race to find their words.',
    'game.codenames.rules': 'Codenames. Players are split into a red team and a blue team. Each team has a spymaster who can see which words belong to red, blue, neither team, or the assassin. The spymaster gives one word and a number. Teammates may guess up to that number of words, plus one. Guessing a word that is not their team\'s ends the turn. Guessing the assassin loses the game immediately. The first team to reveal all of its words wins.',
    'game.herd.name': 'Herd Mentality',
    'game.herd.blurb': 'Write the answer you think most people will write.',
    'game.herd.rules': 'Herd Mentality. Each player writes an answer to the question. Answers that match are grouped. A player whose answer is not in the largest matching group receives a cow. The game ends when a player reaches 3 cows, or after 5 questions. The fewest cows wins.'
  },
  bg: {
    'app.title': 'Телефонни парти игри',
    'app.bootFailed': 'Страницата не можа да се зареди.',
    'app.signInFailed': 'Страницата не можа да влезе.',
    'home.title': 'Телефонно парти',
    'home.lead': 'Отворете една и съща стая на 3–10 телефона. Изберете кратка игра, когато всички са вътре.',
    'home.language': 'Език',
    'home.langEn': 'English',
    'home.langBg': 'Български',
    'home.name': 'Вашето име',
    'home.password': 'Парола на стаята',
    'home.create': 'Създай стая',
    'home.code': 'Код на стаята',
    'home.join': 'Влез',
    'home.localHint': 'Локалните стаи работят между раздели на това устройство, докато не се добави онлайн връзка.',
    'home.liveHint': 'Онлайн стаите се синхронизират между телефоните.',
    'home.connecting': 'Свързване…',
    'home.needPassword': 'Въведете паролата на стаята.',
    'home.stillConnecting': 'Все още се свързва. Опитайте отново след малко.',
    'home.createFailed': 'Стаята не можа да се създаде. Проверете паролата.',
    'room.looking': 'Търсим тази стая… Ако не се появи, проверете кода и името си.',
    'room.title': 'Стая {code}',
    'room.share': 'Тук са {count}. Сканирайте QR кода или отворете линка, после влезте с кода на стаята. Домакинът започва, когато броят пасва на игра.',
    'room.scan': 'Сканирайте този код, за да влезете в стаята.',
    'room.qrAlt': 'QR код за вход в тази стая',
    'room.code': 'Код на стаята: {code}',
    'room.host': 'домакин',
    'room.start': 'Започни {name}',
    'room.needPlayers': 'Нужни са 3–10 души за игра.',
    'room.leaderboard': 'Класиране',
    'room.score': '{name}: {score}',
    'room.startsNext': '{name} започва следващата игра.',
    'room.leave': 'Напусни стаята',
    'room.leaveConfirm': 'Да напуснете тази стая и да се върнете към началната страница?',
    'room.kick': 'Изгони',
    'room.kickConfirm': 'Да премахнете {name} от стаята?',
    'room.kickBan': 'Също забрани на този играч да влиза в стаята',
    'room.confirm': 'Потвърди',
    'room.cancel': 'Отказ',
    'room.kicked': 'Бяхте премахнати от стаята.',
    'room.banned': 'Нямате достъп до тази стая.',
    'room.expired': 'Тази стая приключи.',
    'room.spectating': 'Гледате, докато започне следващата игра.',
    'game.back': 'Към лобито',
    'game.loading': 'Масата се зарежда…',
    'game.unknown': 'Непозната игра.',
    'game.waiting': 'Чакаме {names}.',
    'game.player': 'Играч',
    'game.pictureAlt': 'Картина {id}',
    'dixit.title': 'Картинни улики · рунд {round}/3',
    'dixit.storyteller': 'Разказвач: {name}.',
    'dixit.clue': 'Улика: {clue}',
    'dixit.waitClue': 'Чакаме улика.',
    'dixit.cluePlaceholder': 'Улика',
    'dixit.next': 'Следващ рунд',
    'dixit.over': 'Кратката игра свърши.',
    'dixit.yourCards': 'Вашите карти',
    'dixit.table': 'На масата',
    'dixit.tableEmpty': 'На масата още няма картини.',
    'dixit.pickHand': 'Изберете картина от вашите карти.',
    'dixit.pickTable': 'Изберете картината на разказвача от масата.',
    'spy.title': 'Шпионин',
    'spy.youAreSpy': 'Вие сте шпионинът.',
    'spy.locations': 'Места',
    'spy.guessLocation': 'Познай мястото',
    'spy.accuses': '{by} обвинява {target}.',
    'spy.yes': 'Да',
    'spy.no': 'Не',
    'spy.spyWins': 'Шпионинът печели.',
    'spy.tableWins': 'Масата печели.',
    'spy.result': 'Място: {location}. Шпионин: {spy}.',
    'wave.title': 'Вълна · рунд {round}/3',
    'wave.targetTitle': 'Цел {n}',
    'wave.mark': 'Марка: {n}',
    'wave.hidden': 'Марката е скрита.',
    'wave.cluePlaceholder': 'Улика',
    'wave.giveClue': 'Дай улика',
    'wave.clue': 'Улика: {clue}',
    'wave.guessReadout': 'Познаване: {n} от 100',
    'wave.guessBefore': 'Познаване:',
    'wave.guessAfter': 'от 100',
    'wave.lockGuess': 'Заключи познаването',
    'wave.reveal': 'Цел {target}. {guesses}.',
    'wave.guessed': '{name} позна {value} ({points})',
    'wave.next': 'Напред',
    'wave.done': 'Трите кратки рунда свършиха.',
    'wave.locked': 'Вашето познаване е заключено.',
    'take.title': 'Вземи 5 · един рунд',
    'take.bulls': '{name}: {count} бика',
    'take.row': 'Ред {n}: {cards}',
    'take.noFit': 'Няма ред за {card}. Вземете ред.',
    'take.rowBtn': 'Ред {n}',
    'take.done': 'Най-малко бикове печели краткия рунд.',
    'uno.title': 'Цветове',
    'uno.turn': 'Ред: {name}. Цвят: {color}.',
    'uno.draw': 'Тегли',
    'uno.out': '{name} излезе.',
    'uno.colorPrompt': 'Цвят: червено, жълто, зелено или синьо',
    'uno.red': 'червено',
    'uno.yellow': 'жълто',
    'uno.green': 'зелено',
    'uno.blue': 'синьо',
    'cah.title': 'Карти срещу · рунд {round}/{max}',
    'cah.judge': 'Съдия: {name}',
    'cah.winning': 'Печеливша карта: {card}',
    'cah.next': 'Напред',
    'cah.done': 'Краткият сет свърши.',
    'draw.title': 'Рисувай и познай',
    'draw.drawing': '{name} рисува.',
    'draw.word': 'Дума: {word}',
    'draw.startsWith': 'Думата започва с {letter}',
    'draw.undo': 'Отмени',
    'draw.nextDrawer': 'Следващ рисувач',
    'draw.already': 'Вече познахте думата.',
    'draw.guessPlaceholder': 'Познай',
    'draw.guess': 'Познай',
    'draw.done': 'Всеки рисува веднъж.',
    'phone.title': 'Рисуван телефон',
    'phone.step': 'Рисуван телефон · стъпка {step}',
    'phone.sent': 'Вече изпратихте тази стъпка.',
    'phone.passDrawing': 'Подай рисунката',
    'phone.guessDrawing': 'Познайте рисунката.',
    'phone.passGuess': 'Подай познаването',
    'just.title': 'Само една',
    'just.guesser': 'Познаващ: {name}. Резултат {score}/5.',
    'just.oneWord': 'Една дума',
    'just.sendClue': 'Изпрати улика',
    'just.lookAway': 'Гледайте настрани, докато другите пишат улики.',
    'just.cancelled': 'Всички улики се анулираха.',
    'just.guess': 'Познай',
    'just.clues': 'Улики: {clues}',
    'just.reveal': 'Дума: {word}. Познаване: {guess}.',
    'just.next': 'Следваща дума',
    'just.done': 'Краткият списък с думи свърши.',
    'code.title': 'Кодови имена · {team}',
    'code.left': 'Червени остават {red}. Сини остават {blue}.',
    'code.clue': 'Улика {word} {count}',
    'code.cluePlaceholder': 'Улика',
    'code.giveClue': 'Дай улика',
    'code.endGuessing': 'Край на познаването',
    'code.wins': '{winner} печели.',
    'code.spymasters': 'Шпиони: {red} / {blue}',
    'code.red': 'червени',
    'code.blue': 'сини',
    'herd.title': 'Стадно мислене',
    'herd.cows': '{name}: {count} крави',
    'herd.answerPlaceholder': 'Вашият отговор',
    'herd.lock': 'Заключи отговора',
    'herd.next': 'Напред',
    'herd.done': 'Най-малко крави печели кратката игра.',
    'footer.text': 'Неофициални фен правила. Картинните карти са свободни снимки, не рисунки от Dixit. Текстът на Cards Against Humanity е CC BY-NC-SA. Този сайт е нетърговски.',
    'footer.credits': 'Заслуги',
    'game.dixit.name': 'Картинни улики',
    'game.dixit.blurb': 'Разказвачът дава улика. Всички останали играят подходяща картина.',
    'game.dixit.rules': 'Картинни улики. Един играч е разказвач. Разказвачът избира картина от ръката си и дава улика за нея. Всеки друг играч избира една картина от ръката си. Избраните картини се показват заедно. Всеки друг играч гласува за картината, която смята за тази на разказвача. Играч не може да гласува за своята картина. Ако всеки друг играч гласува за картината на разказвача, или ако никой не го направи, разказвачът получава 0, а всеки друг играч получава 2. Иначе разказвачът получава 3, а всеки играч, гласувал за картината на разказвача, получава 3. Всеки друг играч получава и 1 точка за всеки глас, който е получила картината му. Следващият играч става разказвач. Играта трае 3 рунда. Най-високият резултат печели.',
    'game.spyfall.name': 'Шпионин',
    'game.spyfall.blurb': 'Намерете шпионина. Един кратък рунд, около 6 минути.',
    'game.spyfall.rules': 'Шпионин. Един играч е шпионинът. На всеки друг играч се казва едно и също място и роля на това място. На шпионина не се казва нито едното. Рундът трае 6 минути. Играчите могат да си задават въпроси за мястото. Мястото не бива да се назовава. Всеки играч може да зададе въпрос. Сайтът не задава ред на говорене. Играч може да обвини друг, че е шпионинът. Обвиненият не гласува. Ако повече от половината от другите играчи гласуват да, рундът свършва. Ако обвиненият е бил шпионинът, другите играчи печелят. Ако не, шпионинът печели. Преди края на рунда шпионинът може да назове място. Вярното име печели за шпионина. Грешното име печели за другите играчи. Ако времето изтече и шпионинът не е разкрит, шпионинът печели.',
    'game.wavelength.name': 'Вълна',
    'game.wavelength.blurb': 'Дайте улика по спектър. Масата познава скритата цел.',
    'game.wavelength.rules': 'Вълна. Един играч е екстрасенсът. Екстрасенсът вижда марка по скала между две думи. Екстрасенсът дава улика. Всеки друг играч заключва едно познаване къде е марката. Познаване до 5 от марката носи 4, до 12 носи 3, до 20 носи 2, иначе 0. Екстрасенсът получава 1, ако някое познаване носи 3 или 4. Следващият играч става екстрасенс. Играта трае 3 рунда. Най-високият резултат печели.',
    'game.take5.name': 'Вземи 5',
    'game.take5.blurb': 'Играйте карта в ред. Избягвайте да вземете купчината.',
    'game.take5.rules': 'Вземи 5. Всеки играч има 10 карти, номерирани от 1 до 104. Има 4 реда, всеки започва с една карта. Всеки ход всеки играч играе една карта. Картите се поставят от най-ниската към най-високата. Картата се добавя към реда, чиято последна карта е най-високото число, все още по-малко от изиграната карта. Ако този ред вече има 5 карти, играчът взема тези 5 карти, а изиграната карта става единствената в реда. Ако изиграната карта е по-малка от последната карта на всеки ред, играчът избира ред, взема картите му и поставя изиграната карта като единствена в този ред. Взетите карти носят наказателни точки: 1 за повечето карти, 2 за кратни на 5, 3 за кратни на 10, 5 за кратни на 11 и 7 за 55. Рундът свършва след 10 хода. Най-ниският наказателен резултат печели.',
    'game.uno.name': 'Цветове',
    'game.uno.blurb': 'Съвпаднете цвят или число. Първият играч без карти печели краткия рунд.',
    'game.uno.rules': 'Цветове. На своя ход изиграйте една карта, която съвпада с горната по цвят или по число. Карта за пропускане пропуска следващия играч. Карта за обръщане обръща реда. Карта тегли-2 кара следващия играч да тегли 2 карти и да загуби хода си. Джокерът ви позволява да изберете следващия цвят. Джокер тегли-4 ви позволява да изберете следващия цвят, а следващият играч тегли 4 карти и губи хода си. Ако нямате позволена карта, теглете една карта. Първият играч без карти печели.',
    'game.cah.name': 'Карти срещу',
    'game.cah.blurb': 'Попълнете празното. Съдията избира победител. Кратък сет от рундове.',
    'game.cah.rules': 'Карти срещу. Един играч е съдия. Всеки друг играч играе една карта-отговор за подканата. Съдията избира един от тези отговори. Играчът, който го е изиграл, получава 1. Следващият играч става съдия. Играта трае кратък сет от рундове. Най-високият резултат печели.',
    'game.skribbl.name': 'Рисувай и познай',
    'game.skribbl.blurb': 'Един играч рисува. Всички останали бързат да познаят.',
    'game.skribbl.rules': 'Рисувай и познай. Един играч рисува тайна дума. Другите играчи познават думата. Вярно познаване носи точки, а по-бързото познаване носи повече. Рисувачът получава 1 за всяко вярно познаване. Всеки играч рисува веднъж. Най-високият резултат печели.',
    'game.drawphone.name': 'Рисуван телефон',
    'game.drawphone.blurb': 'Пишете, рисувайте, познавайте и подавайте около масата.',
    'game.drawphone.rules': 'Рисуван телефон. Всеки играч започва с кратка подкана и я рисува. Следващият играч пише какво показва рисунката. Следващият играч рисува това описание. Ходовете се редуват между рисуване и познаване за няколко стъпки. Накрая всяка верига се показва по ред.',
    'game.justone.name': 'Само една',
    'game.justone.blurb': 'Дайте улика от една дума. Повтарящите се улики се анулират.',
    'game.justone.rules': 'Само една. Един играч познава и не вижда тайната дума. Всеки друг играч пише една улика. Ако една и съща улика е написана повече от веднъж, тези улики се махат. Познаващият вижда останалите улики и прави едно познаване. Вярно познаване носи 1. Следващият играч става познаващ. Играта трае 5 думи.',
    'game.codenames.name': 'Кодови имена',
    'game.codenames.blurb': 'Шпионите дават улики. Отборите се надпреварват да намерят думите си.',
    'game.codenames.rules': 'Кодови имена. Играчите се разделят на червен и син отбор. Всеки отбор има шпионин, който вижда кои думи са червени, сини, на никой отбор или на убиеца. Шпионинът дава една дума и число. Съотборниците могат да познаят до това число думи, плюс една. Познаване на дума, която не е на отбора, приключва хода. Познаване на убиеца губи играта веднага. Първият отбор, който разкрие всички свои думи, печели.',
    'game.herd.name': 'Стадно мислене',
    'game.herd.blurb': 'Напишете отговора, който според вас повечето хора ще напишат.',
    'game.herd.rules': 'Стадно мислене. Всеки играч пише отговор на въпроса. Съвпадащите отговори се групират. Играч, чийто отговор не е в най-голямата съвпадаща група, получава крава. Играта свършва, когато играч стигне 3 крави, или след 5 въпроса. Най-малко крави печели.'
  }
}

const UNO_COLORS = {
  red: ['red', 'червено', 'червен', 'червена'],
  yellow: ['yellow', 'жълто', 'жълт', 'жълта'],
  green: ['green', 'зелено', 'зелен', 'зелена'],
  blue: ['blue', 'синьо', 'син', 'синя']
}

let currentLang = detectLang()

function storage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function detectLang() {
  let saved = null
  try {
    saved = storage()?.getItem(STORAGE_KEY)
  } catch {
    saved = null
  }
  if (LANGS.includes(saved)) return saved
  const nav = typeof navigator === 'undefined' ? '' : String(navigator.language || navigator.userLanguage || '')
  return nav.toLowerCase().startsWith('bg') ? 'bg' : 'en'
}

export function getLang() {
  return currentLang
}

export function setLang(lang) {
  currentLang = LANGS.includes(lang) ? lang : 'en'
  try {
    storage()?.setItem(STORAGE_KEY, currentLang)
  } catch {
    // Language still switches for this visit if storage is blocked.
  }
  applyDocumentLang()
  return currentLang
}

export function applyDocumentLang() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = currentLang
  document.title = t('app.title')
}

export function t(key, vars = {}) {
  const table = UI[currentLang] || UI.en
  let text = table[key] ?? UI.en[key] ?? key
  Object.entries(vars).forEach(([name, value]) => {
    text = text.replaceAll(`{${name}}`, String(value ?? ''))
  })
  return text
}

export function uiKeys() {
  return Object.keys(UI.en)
}

export function uiTable(lang) {
  return UI[lang] || {}
}

const bgLower = Object.fromEntries(
  Object.entries(bgContent.strings).map(([key, value]) => [key.toLowerCase(), value])
)

function lookupBg(value) {
  if (value == null) return ''
  const raw = String(value)
  return bgContent.strings[raw]
    || bgContent.strings[raw.toLowerCase()]
    || bgContent.strings[raw.toUpperCase()]
    || bgLower[raw.toLowerCase()]
    || ''
}

export function content(value) {
  if (value == null || value === '') return ''
  if (currentLang !== 'bg') return String(value)
  return lookupBg(value) || String(value)
}

export function contentUpper(value) {
  const text = content(value)
  return currentLang === 'bg' ? text.toLocaleUpperCase('bg-BG') : String(value)
}

export function locationLabel(id, englishName) {
  if (currentLang !== 'bg') return englishName
  return bgContent.locations[id]?.name || content(englishName)
}

export function roleLabel(role) {
  if (role === 'Spy') return currentLang === 'bg' ? 'Шпионин' : 'Spy'
  return content(role)
}

export function matchesCanonical(guess, canonical) {
  const given = normalizeAnswer(guess)
  if (!given || canonical == null || canonical === '') return false
  if (given === normalizeAnswer(canonical)) return true
  const translated = lookupBg(canonical)
  return Boolean(translated) && given === normalizeAnswer(translated)
}

export function parseUnoColor(value) {
  const given = normalizeAnswer(value)
  if (!given) return ''
  return Object.entries(UNO_COLORS).find(([, aliases]) => aliases.some((alias) => normalizeAnswer(alias) === given))?.[0] || ''
}

export function knownError(message) {
  const text = String(message || '')
  if (text === 'home.needPassword' || text === 'Enter the room password.' || text === UI.en['home.needPassword'] || text === UI.bg['home.needPassword']) {
    return t('home.needPassword')
  }
  if (text === 'room.banned' || text === UI.en['room.banned'] || text === UI.bg['room.banned']) {
    return t('room.banned')
  }
  return text
}

applyDocumentLang()
