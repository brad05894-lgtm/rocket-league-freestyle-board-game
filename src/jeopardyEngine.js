import { DEFAULT_JEOPARDY_SET, getJeopardyClue, getJeopardySet, roundClues } from './jeopardyBoards.js'

export const BUZZ_WINDOW_MS = 10000

export const roomPlayers = (room) => Object.values(room?.players || {})
  .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))

export const wagerLimit = (score) => score < 0 ? 500 - score : Math.max(500, score)

export const points = (value) => (value < 0 ? '−$' : '$') + Math.abs(value).toLocaleString('en-US')

export function checkedWager(value, score) {
  const raw = String(value).trim()
  const max = wagerLimit(score)
  const amount = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(amount) || amount > max) {
    throw new Error('Enter a whole-number wager from ' + points(0) + ' to ' + points(max) + '.')
  }
  return amount
}

export function makeDailyDoubles(setId = DEFAULT_JEOPARDY_SET, random = Math.random) {
  return Object.fromEntries(Object.keys(getJeopardySet(setId).rounds).map((round) => {
    const clues = roundClues(round, setId)
    return [round, clues[Math.floor(random() * clues.length)].id]
  }))
}

export function makeJeopardyGame(players, runId, setId = DEFAULT_JEOPARDY_SET) {
  if (!players.length) throw new Error('At least one contestant needs to join.')
  if (!getJeopardySet(setId)) throw new Error('This question set is unavailable.')
  return {
    phase: 'rules',
    roundId: 'normal',
    runId,
    setId,
    rev: 1,
    buzzSeq: 0,
    scores: Object.fromEntries(players.map((player) => [player.id, 0])),
  }
}

export function canBuzz(game, uid) {
  const clue = game?.current
  if (!uid || !clue || !Object.hasOwn(game.scores || {}, uid)) return false
  if (clue.locked?.[uid]) return false
  if (clue.daily) return clue.chooserId === uid
  if (clue.tie) return game.tied?.[uid] === true
  return true
}

export function getRanking(game, roster) {
  const winnerIds = new Set(Object.keys(game.winners || {}))
  const sorted = roster.filter(({ id }) => Object.hasOwn(game.scores || {}, id))
    .map((player) => ({ ...player, score: game.scores[player.id], winner: winnerIds.has(player.id) }))
    .sort((a, b) => b.score - a.score || Number(b.winner) - Number(a.winner) || a.joinedAt - b.joinedAt)
  let rank = 0
  return sorted.map((player, i) => {
    const previous = sorted[i - 1]
    if (!previous || previous.score !== player.score || previous.winner !== player.winner) rank = i + 1
    return { ...player, rank }
  })
}

function assert(condition, message = 'That action is no longer available.') {
  if (!condition) throw new Error(message)
}

function change(game, values) {
  const next = { ...game }
  for (const [key, value] of Object.entries(values)) {
    if (value == null) delete next[key]
    else next[key] = value
  }
  return next
}

function updateClue(game, values, gameValues = {}) {
  return change(game, { ...gameValues, current: change(game.current, values) })
}

function liveBuzz(game) {
  return game.current?.stage === 'open' && game.buzz?.window === game.current.window
    ? game.buzz.uid : null
}

function openBuzz(game, now) {
  const window = (game.buzzSeq || 0) + 1
  return updateClue(game, { stage: 'open', deadline: now + BUZZ_WINDOW_MS, window }, {
    buzzSeq: window, buzz: null,
  })
}

function returnToBoard(game) {
  return change(game, {
    phase: roundClues(game.roundId, game.setId).every(({ id }) => game.used?.[id]) ? 'round-complete' : 'board',
    current: null, buzz: null, dailyWager: null, dailyReady: null,
  })
}

function concludeClue(game, action, result) {
  const pictureClue = getJeopardyClue(game.roundId, game.current.id, game.setId)?.visual
  if (pictureClue) assert(action.photo?.image && action.photo?.response, 'The car reveal is still loading. Try again.')
  const next = change(game, {
    ...(!game.current.tie ? { used: { ...game.used, [game.current.id]: true } } : {}),
    buzz: null, dailyWager: null, dailyReady: null,
    notice: game.current.daily ? change(result, { delta: null }) : result,
  })
  if (result.correct && !pictureClue) return finishClue(next)
  return updateClue(next, { stage: pictureClue ? 'reveal' : 'resolved', deadline: null, wager: null, photo: pictureClue ? action.photo : null })
}

function finishClue(game) {
  if (!game.current.tie) return returnToBoard(game)
  const won = game.notice?.correct && game.notice.uid
  return change(game, {
    phase: won ? 'results' : 'ties',
    ...(won ? { winners: { [game.notice.uid]: true } } : {}),
    current: null, buzz: null,
  })
}

function noAnswer(game, action, dailyEntry) {
  const amount = game.current.daily ? dailyAmount(game, dailyEntry) ?? 0 : 0
  const uid = game.current.chooserId
  const next = amount ? change(game, { scores: { ...game.scores, [uid]: game.scores[uid] - amount } }) : game
  return concludeClue(next, action, { ...(uid && amount ? { uid } : {}), delta: -amount, noAnswer: true })
}

function showClue(game, now) {
  return getJeopardyClue(game.roundId, game.current.id, game.setId)?.visual
    ? openBuzz(game, now)
    : updateClue(game, { stage: 'reading' })
}

function dailyAmount(game, entry) {
  // Older rooms may already have a wager in the shared game. Keep those playable.
  const clue = game.current
  const amount = entry?.amount ?? game.dailyWager?.amount ?? clue.wager
  return clue.chooserId && Number.isSafeInteger(amount) && amount >= 0 && amount <= wagerLimit(game.scores[clue.chooserId])
    ? amount : undefined
}

function finalContestants(game, players) {
  return getRanking(game, players).reverse()
}

const finalAnswer = (entries, uid) => (typeof entries[uid]?.answer === 'string' ? entries[uid].answer : '').trim()

function applyAction(game, action, context) {
  const { players, now, dailyId, dailyEntry, finalEntries = {} } = context
  const { current: clue } = game
  const set = getJeopardySet(game.setId)
  const contestant = (id) => Boolean(id && players.some((player) => player.id === id) && Object.hasOwn(game.scores || {}, id))
  switch (action.type) {
    case 'start-intro':
      assert(game.phase === 'rules')
      return change(game, { phase: 'intro', introIndex: 0 })
    case 'next-category':
      assert(game.phase === 'intro')
      return game.introIndex + 1 < set.rounds[game.roundId].categories.length
        ? change(game, { introIndex: game.introIndex + 1 })
        : change(game, { phase: 'board', introIndex: null })
    case 'pick':
      assert(game.phase === 'board')
      assert(roundClues(game.roundId, game.setId).some(({ id }) => id === action.id) && !game.used?.[action.id],
        'Choose an unused tile.')
      return change(game, { phase: 'clue', current: {
        id: action.id, stage: 'value', locked: {},
        // A Daily Double is not public until the host flips this tile.
      }, notice: null })
    case 'flip':
      assert(game.phase === 'clue' && clue.stage === 'value')
      if (!clue.tie) assert(dailyId, 'The hidden Daily Double could not be loaded. Try again.')
      return clue.id === dailyId
        ? updateClue(game, { daily: true, stage: 'daily-wager' })
        : showClue(game, now)
    case 'choose-daily-contestant':
      assert(game.phase === 'clue' && clue.stage === 'daily-wager' && clue.daily)
      assert(!game.dailyWager && !game.dailyReady, 'The Daily Double wager is already locked.')
      assert(contestant(action.uid), 'Choose the contestant who picked the Daily Double.')
      return updateClue(game, { chooserId: action.uid }, { dailyReady: null })
    case 'show-daily': {
      assert(game.phase === 'clue' && clue.stage === 'daily-wager')
      assert(dailyAmount(game, dailyEntry) !== undefined, 'The Daily Double contestant has not locked in a wager.')
      return showClue(game, now)
    }
    case 'open-buzz':
      assert(game.phase === 'clue' && clue.stage === 'reading')
      return openBuzz(game, now)
    case 'judge': {
      assert(game.phase === 'clue' && clue.stage === 'open')
      const uid = liveBuzz(game)
      assert(uid && uid === action.uid && canBuzz(game, uid), 'There is no response from that contestant to judge.')
      const value = clue.tie ? 0 : clue.daily ? dailyAmount(game, dailyEntry) : getJeopardyClue(game.roundId, clue.id, game.setId).value
      assert(value !== undefined, 'The Daily Double wager could not be loaded. Try again.')
      const delta = action.correct ? value : -value
      const result = { uid, delta, correct: action.correct }
      const next = change(game, { scores: { ...game.scores, [uid]: game.scores[uid] + delta } })
      if (action.correct || clue.daily) return concludeClue(next, action, result)
      const withLockout = updateClue(next, { locked: { ...clue.locked, [uid]: true } }, { notice: result })
      return players.some((player) => canBuzz(withLockout, player.id))
        ? openBuzz(withLockout, now)
        : concludeClue(withLockout, action, result)
    }
    case 'end-clue':
    case 'expire':
      assert(game.phase === 'clue' && ['reading', 'open', 'daily-wager'].includes(clue.stage))
      assert((clue.window ?? null) === (action.buzzWindow ?? null), 'That buzzer window closed.')
      assert(!liveBuzz(game), 'A contestant already buzzed. Rule on their response first.')
      if (action.type === 'expire') assert(clue.stage === 'open' && now >= clue.deadline)
      return noAnswer(game, action, dailyEntry)
    case 'finish-reveal':
      assert(game.phase === 'clue' && ['resolved', 'reveal'].includes(clue.stage))
      return finishClue(game)
    case 'next-round':
      assert(game.phase === 'round-complete')
      return game.roundId === 'normal'
        ? change(game, { phase: 'intro', roundId: 'double', introIndex: 0, notice: null, used: null })
        : change(game, { phase: 'final-wager', notice: null, used: null })
    case 'final-open':
      assert(game.phase === 'final-wager')
      return change(game, { phase: 'final-answer' })
    case 'final-review':
      assert(game.phase === 'final-answer')
      return change(game, { phase: 'final-review', finalPresentation: { step: 'intro' }, finalRulings: null })
    case 'final-begin-reveal': {
      assert(game.phase === 'final-review' && (!game.finalPresentation || game.finalPresentation.step === 'intro'))
      const first = finalContestants(game, players)[0]
      assert(first, 'There are no contestants to reveal.')
      return change(game, { finalPresentation: { step: 'hidden', index: 0, uid: first.id } })
    }
    case 'final-show-response': {
      const item = game.finalPresentation
      assert(game.phase === 'final-review' && item?.step === 'hidden')
      const response = finalAnswer(finalEntries, item.uid)
      return change(game, {
        finalPresentation: { ...item, step: 'shown', response },
      })
    }
    case 'final-next-response': {
      const item = game.finalPresentation
      assert(game.phase === 'final-review' && item?.step === 'shown')
      const response = finalContestants(game, players)[item.index + 1]
      if (response) return change(game, { finalPresentation: { step: 'hidden', index: item.index + 1, uid: response.id } })
      assert(typeof action.finalResponse === 'string' && action.finalResponse.trim(), 'The Final Jeopardy answer is still loading. Try again.')
      return change(game, { finalPresentation: { step: 'answer' }, finalReveal: action.finalResponse })
    }
    case 'final-score': {
      assert(game.phase === 'final-review' && game.finalPresentation?.step === 'answer')
      assert(Object.keys(game.scores).every((uid) => !finalAnswer(finalEntries, uid) || typeof game.finalRulings?.[uid] === 'boolean'),
        'Rule on every submitted response first.')
      const scores = Object.fromEntries(Object.entries(game.scores).map(([uid, score]) => {
        const entry = finalEntries[uid]
        const wager = Number.isSafeInteger(entry?.wager) && entry.wager >= 0 && entry.wager <= wagerLimit(score)
          ? entry.wager : 0
        return [uid, score + (finalAnswer(finalEntries, uid) && game.finalRulings?.[uid] === true ? wager : -wager)]
      }))
      const top = Math.max(...Object.values(scores))
      const tied = Object.fromEntries(Object.entries(scores).filter(([, score]) => score === top).map(([uid]) => [uid, true]))
      const singleWinner = Object.keys(tied).length === 1
      return change(game, {
        phase: singleWinner ? 'results' : 'ties', scores, finalApplied: true,
        finalPresentation: null, finalRulings: null,
        ...(singleWinner ? { winners: tied } : { tied }),
      })
    }
    case 'final-rule':
      assert(game.phase === 'final-review' && game.finalPresentation?.step === 'answer')
      assert(contestant(action.uid) && finalAnswer(finalEntries, action.uid) && typeof action.correct === 'boolean',
        'This contestant has no response to judge.')
      return change(game, { finalRulings: { ...game.finalRulings, [action.uid]: action.correct } })
    case 'pick-tiebreak':
      assert(game.phase === 'ties' && Object.keys(game.tied || {}).length > 1)
      assert(set.backups.some(({ id }) => id === action.id) && !game.backupsUsed?.[action.id])
      return change(game, {
        phase: 'clue', current: { id: action.id, stage: 'value', tie: true, locked: {} },
        backupsUsed: { ...game.backupsUsed, [action.id]: true }, notice: null,
      })
    case 'share-win':
      assert(game.phase === 'ties' && Object.keys(game.tied || {}).length > 1)
      return change(game, { phase: 'results', winners: game.tied })
    default:
      throw new Error('Unknown game action.')
  }
}

export function applyHostAction(game, action, context) {
  assert(game, 'This room is closed.')
  assert((game.rev || 0) === action.rev, 'The game moved on. Use the controls on the current screen.')
  if (action.type === 'end-clue' || action.type === 'choose-daily-contestant') {
    assert((game.dailyReady || null) === (context.expectedDailyReady || null), 'The wager just changed. Use the current controls.')
  }
  return { ...applyAction(game, action, context), rev: (game.rev || 0) + 1 }
}
