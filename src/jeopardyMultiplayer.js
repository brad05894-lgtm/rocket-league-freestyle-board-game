import { get, onValue, ref, runTransaction, set } from 'firebase/database'
import { db } from './firebase'
import {
  cleanPlayerName,
  initializeOnlineIdentity,
  normalizeRoomCode,
  randomRoomCode,
  requireOnlineIdentity,
} from './onlineIdentity'
import {
  getDailyDoubleClueId,
  getJeopardyBoard,
  getJeopardyClue,
  getJeopardyRound,
} from './jeopardyBoards'

const ROOM_ROOT = 'jeopardyRooms'
const MAX_PLAYERS = 4

const roomRef = (code) => ref(db, `${ROOM_ROOT}/${normalizeRoomCode(code)}`)
const activePlayers = (room) => Object.values(room?.players || {})
  .filter((player) => player && !room?.departedPlayers?.[player.id])
  .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))

function requireHost(room, uid) {
  if (room?.hostId !== uid) throw new Error('Only the room creator can do that.')
}

function cleanWager(value, maximum) {
  const wager = Number(value)
  if (!Number.isSafeInteger(wager) || wager < 0 || wager > maximum) {
    throw new Error(`Enter a whole-number wager from 0 to ${maximum}.`)
  }
  return wager
}

function scoreOf(game, uid) {
  const score = Number(game?.scores?.[uid])
  return Number.isFinite(score) ? score : 0
}

function finalPlayers(room) {
  return activePlayers(room).filter((player) => scoreOf(room.game, player.id) > 0)
}

function createRoundState(boardId, roundId) {
  const round = getJeopardyRound(boardId, roundId)
  return Object.fromEntries(round.categories.flatMap((category) => category.clues).map((clue) => [clue.id, 'unused']))
}

function createGame(room, boardId) {
  const players = activePlayers(room)
  if (players.length < 1) throw new Error('At least one contestant must join before starting.')
  return {
    boardId,
    phase: 'board',
    roundId: 'normal',
    selectorId: players[0].id,
    scores: Object.fromEntries(players.map((player) => [player.id, 0])),
    clueStates: createRoundState(boardId, 'normal'),
    current: null,
    final: null,
    startedAt: Date.now(),
  }
}

async function transact(code, uid, mutate) {
  requireOnlineIdentity(uid)
  let failure = ''
  const result = await runTransaction(roomRef(code), (room) => {
    failure = ''
    if (!room) { failure = 'That Jeopardy room no longer exists.'; return }
    try {
      const next = mutate(room)
      return next === undefined ? room : next
    } catch (error) {
      failure = error?.message || 'That action is unavailable.'
      return
    }
  }, { applyLocally: false })
  if (!result.committed) throw new Error(failure || 'The game changed before that action completed. Try again.')
  return result.snapshot.val()
}

export async function createJeopardyRoom(playerName, controlMode = 'hosted') {
  const uid = await initializeOnlineIdentity()
  requireOnlineIdentity(uid)
  const name = cleanPlayerName(playerName)
  if (!['hosted', 'autonomous'].includes(controlMode)) throw new Error('Choose Hosted or Autonomous play.')
  const code = randomRoomCode()
  const now = Date.now()
  const players = controlMode === 'autonomous'
    ? { [uid]: { id: uid, name, joinedAt: now } }
    : {}
  await set(roomRef(code), {
    kind: 'rocket-league-jeopardy',
    status: 'lobby',
    hostId: uid,
    hostName: name,
    controlMode,
    selectedBoardId: 'kickoff-classics',
    usedBoards: {},
    createdAt: now,
    players,
  })
  return code
}

export async function joinJeopardyRoom(roomCode, playerName) {
  const uid = await initializeOnlineIdentity()
  requireOnlineIdentity(uid)
  const code = normalizeRoomCode(roomCode)
  const name = cleanPlayerName(playerName)
  let failure = ''
  const result = await runTransaction(roomRef(code), (room) => {
    failure = ''
    if (!room || room.kind !== 'rocket-league-jeopardy') { failure = 'Jeopardy room not found.'; return }
    if (room.status !== 'lobby') { failure = 'That game has already started.'; return }
    room.players ||= {}
    if (!room.players[uid] && activePlayers(room).length >= MAX_PLAYERS) { failure = 'That Jeopardy room is full.'; return }
    room.players[uid] = room.players[uid] || { id: uid, name, joinedAt: Date.now() }
    room.players[uid].name = name
    if (room.departedPlayers) delete room.departedPlayers[uid]
    return room
  }, { applyLocally: false })
  if (!result.committed) throw new Error(failure || 'Could not join that Jeopardy room.')
  return code
}

export function listenToJeopardyRoom(roomCode, callback, onError = () => {}) {
  return onValue(roomRef(roomCode), (snapshot) => callback(snapshot.exists() ? snapshot.val() : null), onError)
}

export async function selectJeopardyBoard(code, uid, boardId) {
  if (!getJeopardyBoard(boardId)) throw new Error('Choose a valid board.')
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    if (room.status !== 'lobby') throw new Error('The board can only be changed in the lobby.')
    if (room.usedBoards?.[boardId]) throw new Error('That board was already played in this room.')
    room.selectedBoardId = boardId
    return room
  })
}

export async function startJeopardyGame(code, uid) {
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    if (room.status !== 'lobby') throw new Error('This room is not waiting to start.')
    const boardId = room.selectedBoardId
    if (!getJeopardyBoard(boardId) || room.usedBoards?.[boardId]) throw new Error('Choose an unused board.')
    const minimum = 2
    if (activePlayers(room).length < minimum) throw new Error(`This mode needs at least ${minimum} contestant${minimum === 1 ? '' : 's'}.`)
    room.status = 'playing'
    room.game = createGame(room, boardId)
    return room
  })
}

export async function chooseJeopardyClue(code, uid, clueId) {
  return transact(code, uid, (room) => {
    const game = room.game
    if (room.status !== 'playing' || game?.phase !== 'board' || game.current) throw new Error('A clue is already active.')
    const mayChoose = uid === room.hostId || uid === game.selectorId
    if (!mayChoose) throw new Error('The current selector chooses the next clue.')
    if (game.clueStates?.[clueId] !== 'unused') throw new Error('That clue was already used.')
    const clue = getJeopardyClue(game.boardId, game.roundId, clueId)
    if (!clue) throw new Error('That clue is not on this board.')
    const dailyDouble = getDailyDoubleClueId(game.boardId, game.roundId) === clueId
    game.clueStates[clueId] = 'active'
    game.current = {
      clueId,
      dailyDouble,
      stage: dailyDouble ? 'wager' : 'clue',
      buzzOpen: dailyDouble ? false : room.controlMode === 'autonomous',
      buzzWinnerId: '',
      lockedOut: {},
      wager: null,
      selectedAt: Date.now(),
    }
    return room
  })
}

export async function openJeopardyBuzzers(code, uid) {
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    const current = room.game?.current
    if (!current || current.dailyDouble || current.stage !== 'clue') throw new Error('There is no regular clue to open.')
    current.buzzOpen = true
    current.buzzWinnerId = ''
    return room
  })
}

export async function buzzJeopardy(code, uid) {
  return transact(code, uid, (room) => {
    const game = room.game
    const current = game?.current
    if (!room.players?.[uid] || !current?.buzzOpen || current.buzzWinnerId) throw new Error('The buzzer is closed.')
    if (current.lockedOut?.[uid]) throw new Error('You already answered this clue.')
    current.buzzWinnerId = uid
    current.buzzOpen = false
    current.stage = 'answering'
    current.buzzedAt = Date.now()
    return room
  })
}

export async function submitDailyDoubleWager(code, uid, wagerInput) {
  return transact(code, uid, (room) => {
    const game = room.game
    const current = game?.current
    if (!current?.dailyDouble || current.stage !== 'wager' || uid !== game.selectorId) throw new Error('Only the Daily Double player can wager.')
    const round = getJeopardyRound(game.boardId, game.roundId)
    const maximum = Math.max(scoreOf(game, uid), round.multiplier * 500)
    current.wager = cleanWager(wagerInput, maximum)
    current.stage = 'answering'
    current.buzzWinnerId = uid
    return room
  })
}

function canJudge(room, uid, answererId) {
  return room.controlMode === 'hosted' ? uid === room.hostId : uid === answererId
}

export async function judgeJeopardyAnswer(code, uid, correct) {
  return transact(code, uid, (room) => {
    const game = room.game
    const current = game?.current
    const answererId = current?.buzzWinnerId
    if (!current || current.stage !== 'answering' || !answererId) throw new Error('Nobody is answering right now.')
    if (!canJudge(room, uid, answererId)) throw new Error('Only the judge can rule on that response.')
    const clue = getJeopardyClue(game.boardId, game.roundId, current.clueId)
    const amount = current.dailyDouble ? Number(current.wager || 0) : clue.value
    game.scores[answererId] = scoreOf(game, answererId) + (correct ? amount : -amount)
    if (correct || current.dailyDouble) {
      game.selectorId = answererId
      game.clueStates[current.clueId] = 'used'
      game.current = null
      return room
    }
    current.lockedOut ||= {}
    current.lockedOut[answererId] = true
    current.buzzWinnerId = ''
    current.stage = 'clue'
    const eligible = activePlayers(room).some((player) => !current.lockedOut[player.id])
    current.buzzOpen = eligible
    if (!eligible) {
      game.clueStates[current.clueId] = 'used'
      game.current = null
    }
    return room
  })
}

export async function closeJeopardyClue(code, uid) {
  return transact(code, uid, (room) => {
    const game = room.game
    const current = game?.current
    if (!current) throw new Error('There is no clue to close.')
    if (room.controlMode === 'hosted') requireHost(room, uid)
    else if (!room.players?.[uid]) throw new Error('Only a contestant can close this clue.')
    game.clueStates[current.clueId] = 'used'
    game.current = null
    return room
  })
}

export async function advanceJeopardyRound(code, uid) {
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    const game = room.game
    if (game.current) throw new Error('Finish the current clue first.')
    if (Object.values(game.clueStates || {}).some((status) => status !== 'used')) throw new Error('Finish every clue in this round first.')
    if (game.roundId === 'normal') {
      game.roundId = 'double'
      game.clueStates = createRoundState(game.boardId, 'double')
      game.phase = 'board'
    } else {
      const finalists = finalPlayers(room)
      if (!finalists.length) {
        game.phase = 'complete'
        room.status = 'complete'
        room.usedBoards ||= {}
        room.usedBoards[game.boardId] = Date.now()
      } else {
        game.phase = 'final-wager'
        game.final = { submissions: {}, revealed: false, resolved: {} }
      }
    }
    return room
  })
}

export async function submitFinalWager(code, uid, wagerInput) {
  return transact(code, uid, (room) => {
    const game = room.game
    if (game?.phase !== 'final-wager' || !finalPlayers(room).some((player) => player.id === uid)) throw new Error('Only contestants with a positive score play Final Jeopardy.')
    const maximum = Math.max(0, scoreOf(game, uid))
    const wager = cleanWager(wagerInput, maximum)
    game.final.submissions[uid] = { wager, wageredAt: Date.now() }
    return room
  })
}

export async function revealFinalClue(code, uid) {
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    const game = room.game
    if (game?.phase !== 'final-wager') throw new Error('Final Jeopardy is not ready.')
    const ids = finalPlayers(room).map((player) => player.id)
    if (!ids.every((id) => game.final?.submissions?.[id])) throw new Error('Wait for every contestant to submit.')
    game.phase = 'final-answer'
    game.final.clueRevealedAt = Date.now()
    return room
  })
}

export async function submitFinalAnswer(code, uid, answerInput) {
  return transact(code, uid, (room) => {
    const game = room.game
    if (game?.phase !== 'final-answer' || !finalPlayers(room).some((player) => player.id === uid)) throw new Error('Final Jeopardy answers are closed.')
    const answer = String(answerInput || '').trim()
    if (!answer) throw new Error('Enter your Final Jeopardy response.')
    const submission = game.final?.submissions?.[uid]
    if (!submission) throw new Error('Submit a wager first.')
    submission.answer = answer
    submission.answeredAt = Date.now()
    return room
  })
}

export async function revealFinalJeopardy(code, uid) {
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    const game = room.game
    if (game?.phase !== 'final-answer') throw new Error('Final Jeopardy answers are not ready.')
    const ids = finalPlayers(room).map((player) => player.id)
    if (!ids.every((id) => game.final?.submissions?.[id]?.answer)) throw new Error('Wait for every contestant to answer.')
    game.final.revealed = true
    game.phase = 'final-reveal'
    return room
  })
}

export async function judgeFinalJeopardy(code, uid, playerId, correct) {
  return transact(code, uid, (room) => {
    const game = room.game
    if (game?.phase !== 'final-reveal' || !game.final?.revealed) throw new Error('Final responses are not revealed yet.')
    if (!canJudge(room, uid, playerId)) throw new Error('Only the judge can rule on that response.')
    if (game.final.resolved?.[playerId] !== undefined) throw new Error('That response was already scored.')
    const submission = game.final.submissions?.[playerId]
    if (!submission) throw new Error('That player did not submit a response.')
    game.final.resolved ||= {}
    game.final.resolved[playerId] = Boolean(correct)
    game.scores[playerId] = scoreOf(game, playerId) + (correct ? submission.wager : -submission.wager)
    const ids = finalPlayers(room).map((player) => player.id)
    if (ids.every((id) => game.final.resolved[id] !== undefined)) {
      game.phase = 'complete'
      room.status = 'complete'
      room.usedBoards ||= {}
      room.usedBoards[game.boardId] = Date.now()
    }
    return room
  })
}

export async function returnJeopardyToLobby(code, uid) {
  return transact(code, uid, (room) => {
    requireHost(room, uid)
    if (room.status !== 'complete') throw new Error('Finish the current game first.')
    room.status = 'lobby'
    room.game = null
    const unused = ['kickoff-classics', 'ranked-grinder', 'supersonic-mix'].find((id) => !room.usedBoards?.[id])
    room.selectedBoardId = unused || ''
    return room
  })
}

export async function leaveJeopardyRoom(code, uid) {
  return transact(code, uid, (room) => {
    if (room.hostId === uid) return null
    if (!room.players?.[uid]) return room
    delete room.players[uid]
    room.departedPlayers ||= {}
    room.departedPlayers[uid] = Date.now()
    if (room.game?.scores) delete room.game.scores[uid]
    return room
  })
}

export async function getJeopardyRoom(code) {
  const snapshot = await get(roomRef(code))
  return snapshot.exists() ? snapshot.val() : null
}

