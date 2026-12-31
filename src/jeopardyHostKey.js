// Loaded into the judge's view only. Do not attach normal responses or category
// notes to the shared room state.
import { DEFAULT_JEOPARDY_SET, GAME_ONE_HALF_SET } from './jeopardyBoards.js'

const CATEGORY_NOTES = {
  live: 'Every response contains the letters LIVE together. They can be a word by themselves or part of a longer word or title.',
  music: 'Music trivia across rap, rock, electronic music, metal, and jazz. Responses may be artists, groups, or album titles.',
  pros: 'Identify Rocket League pros from RLCS history. A recognizable in-game name is enough.',
  sub: 'Every response contains the letters SUB together, either as a word or inside a longer word.',
  words: 'Build each response from the letters in ROCKET LEAGUE. Ignore spaces and use each letter no more often than it appears in the title. The answers do not have to be about Rocket League.',
  before: 'Solve the two halves. The last word of the first half is the first word of the second, so say that word only once in the combined response.',
  cum: 'Each response contains the letters CUM consecutively.',
  science: 'Questions about elements, matter, and chemical bonds. Judge on the scientific meaning.',
  philosophy: 'Name the philosopher, idea, or thought experiment described.',
  cars: 'Name the Rocket League car body from its silhouette. The buzzer goes live automatically as the picture appears. The photo is revealed after the clue is settled.',
}

const categoryAnswers = {
  live: ['r/LivestreamFail', 'Livestock', 'Saturday Night Live (SNL)', 'Live action', 'Live Aid'],
  music: ['Kendrick Lamar (Kendrick)', 'Nirvana', 'Daft Punk', 'Master of Puppets', 'Miles Davis'],
  pros: ['jstn. (Justin Morales)', 'zen (Alexis Bernier)', 'SquishyMuffinz (Squishy; Mariano Arruda)', 'Turbopolsa (Turbo; Pierre Silfver)', 'kuxir97 (Kuxir; Francesco Cinquemani)'],
  sub: ['Subway', 'A submarine (a nuclear submarine)', 'Substitute Teacher', 'Substitute', 'Subliminal'],
  words: ['LEGO', 'Goku (Son Goku identifies the right character; only Goku fits the letters)', 'Cake', 'Lure', 'Euler'],
  before: [
    'Ender Dragon Ball Z — Ender Dragon + Dragon Ball Z',
    'Amazon Prime Minister — Amazon Prime + Prime Minister',
    'Super Nintendo World of Warcraft — Super Nintendo World + World of Warcraft',
    'League of Legends of the Hidden Temple — League of Legends + Legends of the Hidden Temple',
    'The Dark Side of the Moon Knight — The Dark Side of the Moon + Moon Knight (opening “The” optional)',
  ],
  cum: ['Circumcision', 'Circumference', 'Succumb', 'Incumbent', 'Modicum'],
  science: ['Hydrogen', 'Plasma', 'Ionic bond (ionic bonding)', 'Carbon and hydrogen (either order)', 'Seven (7)'],
  philosophy: ['Plato', 'René Descartes (Descartes)', 'Utilitarianism', 'Categorical imperative', 'Veil of ignorance'],
  cars: ['Octane', 'Dominus', 'Road Hog', 'Takumi', 'Paladin'],
}

const CAR_PHOTOS = ['unveil-n2.webp', 'unveil-x4.webp', 'unveil-k7.webp', 'unveil-m3.webp', 'unveil-q9.webp']
const HOST_ANSWERS = {
  ...Object.fromEntries(Object.entries(categoryAnswers).flatMap(([id, answers]) =>
    answers.map((response, index) => [id + '-' + (index + 1), {
      response,
      ...(id === 'cars' ? { image: CAR_PHOTOS[index] } : {}),
    }]))),
  'backup-border': { response: 'Canada and the United States (either order)' },
  'backup-bonn': { response: 'Bonn' },
  'backup-bell': { response: 'Alexander Graham Bell' },
}

const FINAL_ANSWER = {
  response: '1,600,000 players per day',
  sourceUrl: 'https://www.rocketleague.com/news/rocket-league-birthday-double-drop-rates/',
}

const gameOneHalfNotes = Object.fromEntries(Object.entries(CATEGORY_NOTES).map(([id, note]) =>
  id === 'philosophy' ? ['states', 'Every answer is one of the 50 U.S. states.'] : [id, note]))

const gameOneHalfAnswers = {
  live: ['Delivery (pizza delivery)', 'Liver', 'Liverpool (Liverpool FC)', 'Live and Let Die', 'Gulliver’s Travels'],
  music: ['Drake', 'Linkin Park', 'Frank Ocean', 'Skrillex', 'A Tribe Called Quest'],
  pros: ['GarrettG (Garrett Gordon)', 'M0nkey M00n (Monkey Moon)', 'Kaydop', 'Vatira', 'Deevo'],
  sub: ['Subtitles', 'Subscribe', 'Subwoofer (subwoofer speaker)', 'Sublimation', 'The Subspace Emissary (Subspace Emissary)'],
  words: ['Coal', 'Goat', 'Glare', 'Eagle', 'Regulate'],
  before: [
    'Spider-Man: No Way Home Run — Spider-Man: No Way Home + Home run',
    'The Last of U.S. Open — The Last of Us + U.S. Open (accept “The Last of Us Open”)',
    'Rocket League of Nations — Rocket League + League of Nations',
    'Super Mario Party Animals — Super Mario Party + Party Animals',
    'The Legend of Zelda: Breath of the Wild West — Breath of the Wild + Wild West (series name optional)',
  ],
  cum: ['Cucumber', 'Documentary (documentary film)', 'Accumulate', 'Cumulus clouds (cumulus)', 'Circumvent'],
  science: ['Oxygen', 'Weight (gravitational force)', 'Isotopes', 'Boyle’s law', 'Volt (V)'],
  states: ['California', 'Texas', 'Arkansas', 'Montana', 'Kentucky'],
  cars: ['Fennec', 'Nissan Skyline (Skyline; Nissan Skyline GT-R R34)', 'Scarab', 'Mantis', 'Masamune'],
}

const GAME_ONE_HALF_CAR_PHOTOS = ['unveil-h6.png', 'unveil-a8.png', 'unveil-t4.png', 'unveil-r1.png', 'unveil-c5.png']

const gameTwoNotes = {
  bonds: 'Find the word that connects all three references. It can go before or after each one, and a person can point to a title associated with them.',
  anime: 'Name the anime character or important object described. The clues use the premise or early episodes.',
  palindromes: 'Every answer reads the same backward and forward when you ignore spaces, capitalization, and punctuation.',
  running: 'Name the philosopher or music artist behind each quote. The song or book title isn’t required.',
  mechy: 'Play the silent clip, then unlock the buzzers yourself. The response is the mechanic or combo shown; for a combo, listen for its parts in order.',
  states: 'Every answer is one of the 50 U.S. states.',
  yo: 'Every answer contains Y-O in that order, even inside a longer word.',
  'double-down': 'Every answer repeats a word or part of a word.',
  scramble: 'Unscramble the letters to name a Rocket League car body. Use every letter once. Spaces and capitalization don’t matter.',
  christmas: 'These clues cover the people, events, and traditions behind Christmas history.',
}

const gameTwoAnswers = {
  bonds: [
    'Prime (Optimus Prime, prime number, Amazon Prime)',
    'Bomb (cherry bomb, pipe bomb, time bomb)',
    'Powder (curry powder, gunpowder, talcum powder)',
    'Suit (birthday suit, business suit, Suits)',
    'Box (sandbox, shadow box, shoebox)',
  ],
  anime: ['Naruto Uzumaki (Naruto)', 'Light Yagami (Light)', 'Ryomen Sukuna (Sukuna)', 'The Philosopher’s Stone', 'Jet Black'],
  palindromes: ['Race car', 'Radar', 'Stanley Yelnats (with or without “IV”)', 'Civic (Honda Civic is acceptable)', 'Eevee'],
  running: [
    'Socrates — a traditional paraphrase of his words in Plato’s Apology',
    'Kendrick Lamar (Kendrick) — “Money Trees”',
    'Lauryn Hill — “Doo Wop (That Thing)”',
    'Friedrich Nietzsche (Nietzsche) — Beyond Good and Evil',
    'Albert Camus (Camus) — The Myth of Sisyphus',
  ],
  mechy: [
    'Air dribble',
    'Rapid resets (rapid flip resets)',
    'Ceiling stall → Musty → Psycho',
    'Ceiling pogo → Air dribble → Musty → Arsenal reset → Musty',
    'Evample reset → Musty',
  ],
  states: ['Arizona', 'Alaska', 'Michigan', 'Maine', 'Minnesota'],
  yo: ['Yo-yo', 'Mayonnaise (mayo)', 'Toyota', 'Crayons (Crayola crayons counts)', 'Embryo'],
  'double-down': ['Putt-putt', 'Knock-knock joke', 'Fifty-fifty', 'Mahi-mahi', 'Tuk-tuk'],
  scramble: ['Merc', 'Fennec', 'Breakout', 'Aftershock', 'Insidio'],
  christmas: ['Charles Dickens (Dickens)', 'Saint Nicholas (St. Nick)', '1914', 'Prince Albert (Albert)', 'Sir Henry Cole (Henry Cole)'],
}

export const HOST_KEYS = {
  [DEFAULT_JEOPARDY_SET]: { CATEGORY_NOTES, HOST_ANSWERS, FINAL_ANSWER },
  [GAME_ONE_HALF_SET]: {
    CATEGORY_NOTES: gameOneHalfNotes,
    HOST_ANSWERS: {
      ...Object.fromEntries(Object.entries(gameOneHalfAnswers).flatMap(([id, answers]) =>
        answers.map((response, index) => [id + '-' + (index + 1), {
          response,
          ...(id === 'cars' ? { image: GAME_ONE_HALF_CAR_PHOTOS[index] } : {}),
        }]))),
      'backup-stronghold': { response: 'A stronghold' },
      'backup-mohs': { response: 'The Mohs scale' },
      'backup-michigan': { response: 'Lake Michigan' },
    },
    FINAL_ANSWER: {
      response: 'Core 707',
      sourceUrl: 'https://www.rocketleague.com/news/dropshot-new-game-mode-march-22',
    },
  },
  'game-2': {
    CATEGORY_NOTES: gameTwoNotes,
    HOST_ANSWERS: {
      ...Object.fromEntries(Object.entries(gameTwoAnswers).flatMap(([id, answers]) =>
        answers.map((response, index) => [id + '-' + (index + 1), { response }]))),
      'backup-mars': { response: 'Mars' },
      'backup-ollie': { response: 'An ollie' },
      'backup-torch': { response: 'A torch' },
    },
    FINAL_ANSWER: {
      response: '1v1: 1,355 MMR · 2v2: 1,875 MMR · 3v3: 1,875 MMR',
      targets: [1355, 1875, 1875],
      sourceUrl: 'https://outputlag.com/guides/rocket-league-ranks/',
    },
  },
}
