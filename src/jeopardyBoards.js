const makeClue = (boardId, roundId, categoryIndex, rowIndex, categoryName, multiplier) => {
  const value = (rowIndex + 1) * 100 * multiplier
  return {
    id: `${boardId}-${roundId}-${categoryIndex}-${rowIndex}`,
    value,
    prompt: `MOCK CLUE · ${categoryName} for $${value}. Replace this temporary clue when the real question set is ready.`,
    response: `Sample ${categoryName} response ${rowIndex + 1}`,
  }
}

const makeRound = (boardId, roundId, names, multiplier, dailyDouble) => ({
  id: roundId,
  title: multiplier === 1 ? 'Jeopardy!' : 'Double Jeopardy!',
  multiplier,
  dailyDouble,
  categories: names.map((name, categoryIndex) => ({
    id: `${boardId}-${roundId}-category-${categoryIndex}`,
    name,
    clues: Array.from({ length: 5 }, (_, rowIndex) =>
      makeClue(boardId, roundId, categoryIndex, rowIndex, name, multiplier)
    ),
  })),
})

const makeBoard = ({ id, name, description, normal, double, normalDaily, doubleDaily, finalCategory }) => ({
  id,
  name,
  description,
  rounds: {
    normal: makeRound(id, 'normal', normal, 1, normalDaily),
    double: makeRound(id, 'double', double, 2, doubleDaily),
  },
  final: {
    category: finalCategory,
    prompt: `MOCK FINAL JEOPARDY · ${finalCategory}. Replace this temporary clue with the real Final Jeopardy question.`,
    response: `Sample ${finalCategory} final response`,
  },
})

// These are fixed mock boards. Their order and clue locations never randomize,
// so a host can choose an unused board and avoid repeating a question set.
export const JEOPARDY_BOARDS = [
  makeBoard({
    id: 'kickoff-classics',
    name: 'Kickoff Classics',
    description: 'A broad mock board for testing the full game flow.',
    normal: ['Car Bodies', 'Arenas', 'Core Mechanics', 'Game Modes', 'Boost Basics', 'Rocket League 101'],
    double: ['Esports', 'Advanced Mechanics', 'Strategy', 'Training', 'RL History', 'Wild Card'],
    normalDaily: { category: 2, row: 3 },
    doubleDaily: { category: 4, row: 1 },
    finalCategory: 'Championship Moments',
  }),
  makeBoard({
    id: 'ranked-grinder',
    name: 'Ranked Grinder',
    description: 'A second fixed mock set with no repeated tiles from Board 1.',
    normal: ['Hitboxes', 'Kickoffs', 'Defense', 'Offense', 'Customization', 'Ranks'],
    double: ['Pro Players', 'Map Knowledge', 'Controls', 'Terminology', 'Competitive Play', 'Deep Cuts'],
    normalDaily: { category: 5, row: 2 },
    doubleDaily: { category: 1, row: 4 },
    finalCategory: 'The Rocket League Meta',
  }),
  makeBoard({
    id: 'supersonic-mix',
    name: 'Supersonic Mix',
    description: 'A third temporary set for testing replay and board history.',
    normal: ['Decals', 'Goal Explosions', 'Rotation', 'Aerial Play', 'Casual Modes', 'Quick Chats'],
    double: ['LAN Events', 'Freestyle', 'Patch History', 'Workshop Maps', 'Team Play', 'Mystery Category'],
    normalDaily: { category: 0, row: 4 },
    doubleDaily: { category: 3, row: 3 },
    finalCategory: 'Icons of Rocket League',
  }),
]

export const JEOPARDY_BOARD_BY_ID = Object.fromEntries(
  JEOPARDY_BOARDS.map((board) => [board.id, board])
)

export function getJeopardyBoard(boardId) {
  return JEOPARDY_BOARD_BY_ID[boardId] || null
}

export function getJeopardyRound(boardId, roundId) {
  return getJeopardyBoard(boardId)?.rounds?.[roundId] || null
}

export function getJeopardyClue(boardId, roundId, clueId) {
  const round = getJeopardyRound(boardId, roundId)
  if (!round) return null
  return round.categories.flatMap((category) => category.clues).find((clue) => clue.id === clueId) || null
}

export function getDailyDoubleClueId(boardId, roundId) {
  const round = getJeopardyRound(boardId, roundId)
  if (!round) return ''
  return round.categories[round.dailyDouble.category]?.clues[round.dailyDouble.row]?.id || ''
}

