// Imported on demand by the host's Fast Money screen only.
import { DEFAULT_JEOPARDY_SET, GAME_ONE_HALF_SET } from './jeopardyBoards.js'

const gameOneFastMoney = {
  surveyId: 'FM-RL-02',
  questions: [
    'Complete the phrase “Heart ___.”',
    'Name a word that rhymes with “team.”',
    'Name a character from the original Super Smash Bros. on N64.',
    'Name a zoo animal.',
    'Name a Rocket League pro, current or retired.',
  ],
  topAnswers: [
    { answer: 'Heart attack', points: 26 },
    { answer: 'Dream', points: 24 },
    { answer: 'Mario', points: 22 },
    { answer: 'Lion', points: 24 },
    { answer: 'Zen', points: 14 },
  ],
}

export const FAST_MONEY_DECKS = {
  [DEFAULT_JEOPARDY_SET]: gameOneFastMoney,
  [GAME_ONE_HALF_SET]: gameOneFastMoney,
  'game-2': {
    surveyId: 'FM-RL-01',
    questions: [
      'Name a kitchen appliance.',
      'Name a Rocket League map.',
      'Name a sport.',
      'Name a reason you’d blame your Rocket League teammate for losing.',
      'Name a nickname for a significant other.',
    ],
    topAnswers: [
      { answer: 'Microwave', points: 26 },
      { answer: 'DFH Stadium', points: 25 },
      { answer: 'Soccer', points: 21 },
      { answer: 'Whiffed / missed the ball', points: 24 },
      { answer: 'Babe / baby', points: 38 },
    ],
  },
}
