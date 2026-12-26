export const FAST_MONEY_QUESTION_COUNT = 5
const RUN_MS = 30000
const EXTRA_TIME_MS = 10000
const REVEAL_STEPS = FAST_MONEY_QUESTION_COUNT * 4

export function checkFastMoneySheet(raw) {
  const sheet = {}
  for (let question = 1; question <= FAST_MONEY_QUESTION_COUNT; question++) {
    const row = raw?.[question]
    const answer = typeof row?.answer === 'string' ? row.answer.trim() : ''
    const rawPoints = row?.points
    if (answer.length > 100) throw new Error('Keep each answer to 100 characters or less.')
    if (!answer) {
      if (rawPoints != null && rawPoints !== '' && String(rawPoints).trim() !== '0') {
        throw new Error('Enter an answer before giving it points (question ' + question + ').')
      }
      sheet[question] = { answer: '', points: 0 }
      continue
    }
    const token = String(rawPoints ?? '').trim()
    if (!/^\d{1,3}$/.test(token) || Number(token) > 100) {
      throw new Error('Enter a whole-number score from 0 to 100 for question ' + question + '.')
    }
    sheet[question] = { answer, points: Number(token) }
  }
  return sheet
}

export function fastMoneyTotals(fast) {
  return [0, 1].map((round) =>
    Object.values(fast.shown?.[round] || {}).reduce((total, item) => total + (item?.points ?? 0), 0))
}

export function makeFastMoney(finalistIds) {
  return { step: 'rules', finalistIds, round: 0, attempt: 0 }
}

function check(condition, message = 'That Fast Money action is no longer available.') {
  if (!condition) throw new Error(message)
}

function stopRun(fast) {
  const { deadline, ...next } = fast
  return { ...next, step: 'buffer' }
}

function revealNext(fast, raw) {
  const index = fast.revealAt
  const round = Math.floor((index % 4) / 2)
  const question = Math.floor(index / 4) + 1
  const showingPoints = index % 2 === 1
  const item = raw?.[round]?.[question]
  check(item && typeof item.answer === 'string' && Number.isInteger(item.points) && item.points >= 0 && item.points <= 100,
    'The saved score sheet is missing. Try again.')
  const previous = fast.shown?.[round]?.[question]
  const row = showingPoints ? { ...previous, points: item.points } : { answer: item.answer || 'No answer' }
  const next = {
    ...fast,
    shown: { ...fast.shown, [round]: { ...fast.shown?.[round], [question]: row } },
    revealAt: index + 1,
  }
  return index + 1 === REVEAL_STEPS ? { ...next, step: 'winner' } : next
}

export function applyFastMoneyAction(game, action, { now, qualification, fastMoneySheets = {} }) {
  const fast = game.fastMoney
  const go = (next) => ({ ...game, phase: 'fast-money', fastMoney: next })
  if (action.type === 'fm-open') {
    check(qualification && !fast, 'Finish Jeopardy before starting Fast Money.')
    const { first, secondCandidates } = qualification
    check(first && secondCandidates.length > 0, 'Fast Money needs two contestants.')
    const needsPicker = secondCandidates.length > 1
    const secondId = needsPicker ? action.uid : secondCandidates[0].id
    check(needsPicker ? secondCandidates.some(({ id }) => id === secondId) : action.uid == null,
      needsPicker ? 'Choose someone tied for second place.' : 'Second place already qualified for Fast Money.')
    return {
      ...go(makeFastMoney([first.id, secondId])),
      jeopardyLeaderId: first.id,
    }
  }
  check(game.phase === 'fast-money' && fast)
  switch (action.type) {
    case 'fm-next':
      check(fast.step === 'rules')
      return go({ ...fast, step: 'ready' })
    case 'fm-start':
    case 'fm-retry':
      check(action.type === 'fm-start' ? fast.step === 'ready' : ['running', 'buffer', 'entry'].includes(fast.step))
      return go({ ...fast, step: 'running', deadline: now + RUN_MS, attempt: fast.attempt + 1 })
    case 'fm-add-time':
      check(fast.step === 'running' && action.attempt === fast.attempt && Number.isFinite(fast.deadline))
      return go({ ...fast, deadline: Math.max(fast.deadline, now) + EXTRA_TIME_MS })
    case 'fm-finish':
    case 'fm-expire':
      check(fast.step === 'running' && action.attempt === fast.attempt)
      if (action.type === 'fm-expire') check(now >= fast.deadline)
      return go(stopRun(fast))
    case 'fm-entry':
      check(fast.step === 'buffer')
      return go({ ...fast, step: 'entry' })
    case 'fm-save': {
      check(fast.step === 'entry' && action.attempt === fast.attempt && action.round === fast.round)
      const record = fastMoneySheets[fast.round]
      check(record, 'The score sheet has not been saved.')
      if (fast.round === 0) return go({ ...fast, step: 'ready', round: 1, firstSheet: record.key })
      check(fast.firstSheet, 'The first score sheet is missing.')
      return go({ ...fast, step: 'reveal-ready', secondSheet: record.key })
    }
    case 'fm-start-reveal':
      check(fast.step === 'reveal-ready' && fast.firstSheet && fast.secondSheet)
      return go({ ...fast, step: 'reveal', revealAt: 0 })
    case 'fm-reveal': {
      check(fast.step === 'reveal' && fast.revealAt < REVEAL_STEPS)
      const next = revealNext(fast, fastMoneySheets)
      if (next.step !== 'winner') return go(next)
      const [first, second] = fastMoneyTotals(next)
      const championId = next.finalistIds[second > first ? 1 : 0]
      return { ...game, phase: 'results', fastMoney: next, winners: { [championId]: true } }
    }
    default:
      throw new Error('Unknown Fast Money action.')
  }
}
