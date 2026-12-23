// Loaded into the judge's view only. Do not attach normal responses or category
// notes to the shared room state.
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

export const HOST_KEYS = {
  'mogul-money-1': { CATEGORY_NOTES, HOST_ANSWERS, FINAL_ANSWER },
}
