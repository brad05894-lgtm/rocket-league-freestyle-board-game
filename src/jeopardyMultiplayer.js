import { child, get, onValue, ref, runTransaction, serverTimestamp, set, update } from 'firebase/database'
import { db } from './firebase'
import {
  cleanPlayerName, initializeOnlineIdentity, normalizeRoomCode, randomRoomCode, requireOnlineIdentity,
} from './onlineIdentity'
import { applyHostAction, canBuzz, checkedWager, makeDailyDoubles, makeJeopardyGame, parseMmrAnswer, roomPlayers } from './jeopardyEngine.js'
import { DEFAULT_JEOPARDY_SET, getJeopardySet } from './jeopardyBoards.js'
import { checkFastMoneySheet } from './fastMoneyEngine.js'

const ROOMS = 'hostedJeopardyRooms'
const SECRETS = 'hostedJeopardySecrets'
const ENTRIES = 'hostedJeopardyEntries'
const DAILY_WAGERS = 'hostedJeopardyDailyWagers'
const roomPath = (code) => ROOMS + '/' + normalizeRoomCode(code)
const roomRef = (code) => ref(db, roomPath(code))
const secretRef = (code) => ref(db, SECRETS + '/' + normalizeRoomCode(code))
const fastMoneySheetsRef = (code, game) => child(secretRef(code), 'fastMoney/' + game.runId)
const entryPath = (code, runId) => ENTRIES + '/' + normalizeRoomCode(code) + '/' + runId
const dailyWagerPath = (code, runId, clue) => DAILY_WAGERS + '/' + normalizeRoomCode(code) + '/' + runId + '/' + clue.id + '/' + clue.chooserId

const noRoom = 'No Jeopardy room with that code. Ask the host to send the code from their open lobby.'
let offset = 0
export const jeopardyNow = () => Date.now() + offset
export function syncJeopardyClock() {
  return onValue(ref(db, '.info/serverTimeOffset'), (snapshot) => {
    const value = Number(snapshot.val())
    if (Number.isFinite(value)) offset = value
  })
}

export async function createJeopardyRoom(name) {
  const uid = requireOnlineIdentity(await initializeOnlineIdentity())
  const code = randomRoomCode()
  await set(roomRef(code), {
    hostId: uid, hostName: cleanPlayerName(name), createdAt: serverTimestamp(), game: { phase: 'lobby' },
  })
  return code
}

export async function joinJeopardyRoom(roomCode, name) {
  const uid = requireOnlineIdentity(await initializeOnlineIdentity())
  const code = normalizeRoomCode(roomCode)
  const snapshot = await get(roomRef(code)).catch((error) => {
    if (permissionDenied(error)) throw new Error('This game has already started or the Jeopardy Firebase rules are missing. Ask the host to check the room.')
    throw error
  })
  const room = snapshot.val()
  if (!room) throw new Error(noRoom)
  if (room.hostId === uid || room.players?.[uid]) return code
  if (room.game?.phase !== 'lobby') throw new Error('The game has already started.')
  await set(ref(db, roomPath(code) + '/players/' + uid), {
    id: uid, name: cleanPlayerName(name), joinedAt: serverTimestamp(),
  })
  return code
}

export function listenToJeopardyRoom(code, onRoom, onError) {
  requireOnlineIdentity()
  return onValue(roomRef(code), (snapshot) => onRoom(snapshot.val()), onError)
}

function permissionDenied(error) {
  return /permission.denied/i.test(error?.code || error?.message || '')
}

function requireHost(room) {
  const uid = requireOnlineIdentity()
  if (room?.hostId !== uid) throw new Error('Only the room host can do that.')
  return uid
}

async function transact(reference, mutate) {
  let failure
  const result = await runTransaction(reference, (value) => {
    failure = undefined
    // A fresh client may start with a cold cache. Let Firebase retry with the server value.
    if (value === null) return null
    try {
      return mutate(value)
    } catch (error) {
      failure = error
      return undefined
    }
  }, { applyLocally: false })
  if (!result.committed) throw failure || new Error('The room changed before that action completed. Try again.')
  if (!result.snapshot.exists()) throw new Error('This room is closed.')
  return result.snapshot.val()
}

export async function startJeopardy(code, room, setId = DEFAULT_JEOPARDY_SET) {
  requireHost(room)
  const selected = getJeopardySet(setId)
  if (selected.id !== setId) throw new Error('This question set is unavailable.')
  setId = selected.id
  const runId = randomRoomCode()
  const replacement = { runId, setId, daily: makeDailyDoubles(setId) }
  const secret = await runTransaction(ref(db, SECRETS + '/' + normalizeRoomCode(code) + '/' + setId),
    (existing) => existing || replacement, { applyLocally: false })
  const plan = secret.snapshot.val()
  if (!plan?.daily?.normal || !plan?.daily?.double) throw new Error('The Daily Doubles could not be set up.')
  await transact(roomRef(code), (latest) => {
    requireHost(latest)
    if (latest.game?.phase !== 'lobby') throw new Error('This game has already started.')
    return { ...latest, game: makeJeopardyGame(roomPlayers(latest), plan.runId, plan.setId || setId) }
  })
}

export async function jeopardyHostAction(code, room, action) {
  requireHost(room)
  if (!room.game) throw new Error('No active game.')
  const game = room.game
  if (action.type.startsWith('fm-')) return fastMoneyHostAction(code, room, action)
  const firstPlaceDraw = action.type === 'draw-first-place' ? Math.random() : undefined
  const readWager = game.current?.daily && game.current.chooserId && game.dailyReady === game.current.chooserId &&
    ['show-daily', 'judge', 'end-clue', 'expire'].includes(action.type)
  const finalUid = action.type === 'final-show-response' ? game.finalPresentation?.uid
    : action.type === 'final-rule' ? action.uid : null
  const readFinalReview = action.type === 'final-next-response' && Array.isArray(action.finalTargets)
  const readFinalEntries = action.type === 'final-score' || readFinalReview
  const finalEntry = readFinalEntries || finalUid ? ref(db, entryPath(code, game.runId)) : null
  const [secret, finals, daily] = await Promise.all([
    action.type === 'flip' && !game.current?.tie ? get(secretRef(code)) : null,
    readFinalEntries ? get(finalEntry)
      : finalUid ? get(child(finalEntry, 'answer/' + finalUid)) : null,
    readWager ? get(ref(db, dailyWagerPath(code, game.runId, game.current))) : null,
  ])
  if (readWager && !daily?.exists()) throw new Error('The Daily Double wager is still syncing. Try again.')
  return transact(ref(db, roomPath(code) + '/game'), (latest) =>
    applyHostAction(latest, { ...action, rev: game.rev }, {
      players: roomPlayers(room), now: jeopardyNow(), firstPlaceDraw,
      dailyId: dailyClueId(secret?.val(), latest),
      dailyEntry: daily?.val(), expectedDailyReady: game.dailyReady,
      finalEntries: finalUid ? { [finalUid]: { answer: finals?.val() } } : finalEntriesByPlayer(finals?.val()),
    }))
}

async function fastMoneyHostAction(code, room, action) {
  const game = room.game
  const fast = game.fastMoney
  const gameRef = child(roomRef(code), 'game')
  const send = (extra = {}, fastMoneySheets = {}) => transact(gameRef, (latest) => (
    applyHostAction(latest, { type: action.type, rev: game.rev, ...extra }, {
      players: roomPlayers(room), now: jeopardyNow(), fastMoneySheets,
    })
  ))
  if (action.type === 'fm-open') return send({ uid: action.uid })
  if (action.type === 'fm-save') {
    if (game.phase !== 'fast-money' || fast?.step !== 'entry' || fast?.round !== action.round || fast?.attempt !== action.attempt) {
      throw new Error('The round changed. Open the current score sheet.')
    }
    const rows = checkFastMoneySheet(action.rows)
    // An immutable key keeps a slow or stale host save from replacing a sheet that was already locked.
    const key = 'sheet-' + game.rev + '-' + randomRoomCode()
    await set(child(fastMoneySheetsRef(code, game), key), rows)
    return send({ round: action.round, attempt: action.attempt }, { [fast.round]: { key } })
  }
  if (action.type === 'fm-reveal' && fast?.step === 'reveal' && Number.isInteger(fast.revealAt)) {
    const round = Math.floor((fast.revealAt % 4) / 2)
    const key = round === 0 ? fast.firstSheet : fast.secondSheet
    if (!key) throw new Error('The saved score sheet is missing.')
    const question = Math.floor(fast.revealAt / 4) + 1
    const row = await get(child(fastMoneySheetsRef(code, game), key + '/' + question))
    return send({}, { [round]: { [question]: row.val() } })
  }
  return send({ attempt: action.attempt })
}

export async function readFastMoneyFirstAnswers(code, hostId, runId, key) {
  requireHost({ hostId })
  const rows = (await get(child(fastMoneySheetsRef(code, { runId }), key))).val()
  if (!rows) throw new Error('The first score sheet is unavailable.')
  return Object.fromEntries(Object.entries(rows)
    .filter(([, row]) => typeof row?.answer === 'string')
    .map(([number, row]) => [number, { answer: row.answer }]))
}

function dailyClueId(plan, game) {
  const selected = plan?.[game.setId || DEFAULT_JEOPARDY_SET]
  return (selected || (plan?.runId === game.runId ? plan : null))?.daily?.[game.roundId]
}

export async function buzzJeopardy(code, game) {
  const uid = requireOnlineIdentity()
  const clue = game?.current
  if (game?.phase !== 'clue' || clue?.stage !== 'open' || game.buzz ||
      !canBuzz(game, uid) || clue.deadline <= jeopardyNow()) return false
  try {
    const result = await runTransaction(ref(db, roomPath(code) + '/game/buzz'),
      (existing) => existing == null ? { uid, window: clue.window } : undefined,
      { applyLocally: false })
    return result.committed
  } catch (error) {
    // A simultaneous buzz, an expired timer, or a stale window is a normal loss of priority.
    if (permissionDenied(error)) return false
    throw error
  }
}

export async function wagerDailyDouble(code, game, raw) {
  const uid = requireOnlineIdentity()
  if (game.current?.chooserId !== uid || game.current.stage !== 'daily-wager' || game.dailyReady || game.dailyWager) {
    throw new Error('Your Daily Double wager is already locked or unavailable.')
  }
  const amount = checkedWager(raw, game.scores[uid])
  await update(ref(db), {
    [dailyWagerPath(code, game.runId, game.current)]: { amount },
    [roomPath(code) + '/game/dailyReady']: uid,
  })
}

export function listenToDailyWager(code, game, onAmount, onError) {
  requireOnlineIdentity()
  return onValue(ref(db, dailyWagerPath(code, game.runId, game.current)),
    (snapshot) => onAmount(snapshot.val()?.amount ?? null), onError)
}

export function listenToOwnFinal(code, runId, uid, onEntry, onError) {
  requireOnlineIdentity(uid)
  const entry = {}
  const subscriptions = ['wager', 'answer'].map((field) => onValue(ref(db, entryPath(code, runId) + '/' + field + '/' + uid),
    (snapshot) => {
      if (snapshot.exists()) entry[field] = snapshot.val()
      else delete entry[field]
      onEntry({ ...entry })
    }, onError))
  return () => subscriptions.forEach((unsubscribe) => unsubscribe())
}

function finalEntriesByPlayer(values) {
  const wager = values?.wager || {}
  const answer = values?.answer || {}
  return Object.fromEntries(Array.from(new Set([...Object.keys(wager), ...Object.keys(answer)]), (uid) => [uid, {
    wager: wager[uid], answer: answer[uid],
  }]))
}

export function listenToFinalReview(code, room, onEntries, onError) {
  requireHost(room)
  return onValue(ref(db, entryPath(code, room.game.runId)), (snapshot) => onEntries(finalEntriesByPlayer(snapshot.val())), onError)
}

export async function submitJeopardyFinal(code, game, field, raw) {
  const uid = requireOnlineIdentity()
  if (!Object.hasOwn(game.scores || {}, uid)) throw new Error('You are not a contestant in Final Jeopardy.')
  let value
  if (field === 'wager' && game.phase === 'final-wager') {
    value = checkedWager(raw, game.scores[uid])
  } else if (field === 'answer' && game.phase === 'final-answer') {
    if (getJeopardySet(game.setId)?.final.scoring === 'closest-sum') {
      const guesses = parseMmrAnswer(raw)
      if (!guesses) throw new Error('Enter a whole-number MMR for each playlist.')
      // Keep the existing private answer field and its Firebase string validation.
      value = guesses.map((guess) => guess.toLocaleString('en-US')).join(' / ')
    } else {
      value = String(raw).trim()
      if (!value || value.length > 80) throw new Error('Enter a response of 1–80 characters.')
    }
  } else {
    throw new Error('Final Jeopardy is no longer accepting that submission.')
  }
  await update(ref(db), {
    [entryPath(code, game.runId) + '/' + field + '/' + uid]: value,
    [roomPath(code) + '/ready/' + uid + '/' + field]: true,
  })
}

export async function closeJeopardyRoom(code, room) {
  requireHost(room)
  const validCode = normalizeRoomCode(code)
  await update(ref(db), {
    [roomPath(validCode)]: null,
    [SECRETS + '/' + validCode]: null,
    [ENTRIES + '/' + validCode]: null,
    [DAILY_WAGERS + '/' + validCode]: null,
  })
}

export async function leaveJeopardyLobby(code, room) {
  const uid = requireOnlineIdentity()
  if (room.hostId === uid || room.game?.phase !== 'lobby' || !room.players?.[uid]) return
  await set(ref(db, roomPath(code) + '/players/' + uid), null)
}
