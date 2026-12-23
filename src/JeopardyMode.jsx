import { useEffect, useMemo, useRef, useState } from 'react'
import { initializeOnlineIdentity } from './onlineIdentity'
import { JEOPARDY_BOARDS, getJeopardyBoard, getJeopardyClue, getJeopardyRound } from './jeopardyBoards'
import {
  advanceJeopardyRound,
  buzzJeopardy,
  chooseJeopardyClue,
  closeJeopardyClue,
  createJeopardyRoom,
  joinJeopardyRoom,
  judgeFinalJeopardy,
  judgeJeopardyAnswer,
  leaveJeopardyRoom,
  listenToJeopardyRoom,
  openJeopardyBuzzers,
  returnJeopardyToLobby,
  revealFinalClue,
  revealFinalJeopardy,
  selectJeopardyBoard,
  startJeopardyGame,
  submitDailyDoubleWager,
  submitFinalAnswer,
  submitFinalWager,
} from './jeopardyMultiplayer'
import './jeopardy.css'

const SESSION_KEY = 'rl-jeopardy-session-v1'

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') } catch { return null }
}

function saveSession(code, uid) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ code, uid }))
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}

let audioContext
function playJeopardySound(kind, enabled) {
  if (!enabled || typeof window === 'undefined') return
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  audioContext ||= new AudioContextClass()
  audioContext.resume?.().catch(() => {})
  const tones = kind === 'buzz' ? [[190, 0], [380, .06]] : kind === 'correct' ? [[523, 0], [659, .09], [784, .18]] : [[240, 0], [180, .12]]
  tones.forEach(([frequency, delay]) => {
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    const start = audioContext.currentTime + delay
    oscillator.type = kind === 'wrong' ? 'sawtooth' : 'square'
    oscillator.frequency.setValueAtTime(frequency, start)
    gain.gain.setValueAtTime(.0001, start)
    gain.gain.exponentialRampToValueAtTime(.05, start + .01)
    gain.gain.exponentialRampToValueAtTime(.0001, start + .13)
    oscillator.connect(gain); gain.connect(audioContext.destination)
    oscillator.start(start); oscillator.stop(start + .15)
  })
}

function PlayerScores({ room, uid }) {
  const players = Object.values(room?.players || {}).filter(Boolean).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))
  const scores = room?.game?.scores || {}
  const selectorId = room?.game?.selectorId
  return <div className="jeopardy-scores" aria-label="Scores">
    {players.map((player, index) => <div className={`jeopardy-score p${index + 1}${selectorId === player.id ? ' is-selector' : ''}`} key={player.id}>
      <span>{player.name}{player.id === uid ? ' (You)' : ''}</span>
      <strong>${Number(scores[player.id] || 0).toLocaleString()}</strong>
      {selectorId === player.id && <small>selects</small>}
    </div>)}
  </div>
}

function JeopardyBoard({ room, uid, run }) {
  const game = room.game
  const round = getJeopardyRound(game.boardId, game.roundId)
  const canSelect = uid === room.hostId || uid === game.selectorId
  return <section className="jeopardy-board-shell">
    <div className="jeopardy-round-heading">
      <span>{getJeopardyBoard(game.boardId)?.name}</span>
      <strong>{round.title}</strong>
    </div>
    <div className="jeopardy-board" style={{ '--categories': round.categories.length }}>
      {round.categories.map((category) => <div className="jeopardy-category" key={category.id}>
        <h2>{category.name}</h2>
        {category.clues.map((clue) => {
          const status = game.clueStates?.[clue.id] || 'unused'
          return <button
            key={clue.id}
            className={`jeopardy-tile is-${status}`}
            disabled={!canSelect || status !== 'unused'}
            onClick={() => run(() => chooseJeopardyClue(room.code, uid, clue.id))}
            aria-label={`${category.name} for ${clue.value}`}
          >{status === 'unused' ? `$${clue.value}` : ''}</button>
        })}
      </div>)}
    </div>
    {!canSelect && <p className="jeopardy-status">Waiting for {room.players?.[game.selectorId]?.name || 'the selector'} to choose a clue.</p>}
  </section>
}

function CurrentClue({ room, uid, run, soundEnabled }) {
  const [wager, setWager] = useState('')
  const [answerRevealed, setAnswerRevealed] = useState(false)
  const current = room.game.current
  const clue = getJeopardyClue(room.game.boardId, room.game.roundId, current.clueId)
  const round = getJeopardyRound(room.game.boardId, room.game.roundId)
  const answererId = current.buzzWinnerId
  const answerer = room.players?.[answererId]
  const isHost = uid === room.hostId
  const isAnswerer = uid === answererId
  const isSelector = uid === room.game.selectorId
  const hosted = room.controlMode === 'hosted'
  const mayJudge = hosted ? isHost : isAnswerer
  const dailyMaximum = Math.max(Number(room.game.scores?.[uid] || 0), round.multiplier * 500)

  useEffect(() => { setAnswerRevealed(false); setWager('') }, [current.clueId, current.stage])

  return <div className="jeopardy-clue-backdrop">
    <section className={`jeopardy-clue-card${current.dailyDouble ? ' is-daily-double' : ''}`}>
      <p className="jeopardy-clue-kicker">{current.dailyDouble ? 'DAILY DOUBLE' : `${round.title} · $${clue.value}`}</p>
      {current.dailyDouble && current.stage === 'wager' ? <>
        <h2>{room.players?.[room.game.selectorId]?.name} found the Daily Double!</h2>
        {isSelector ? <form className="jeopardy-wager" onSubmit={(event) => {
          event.preventDefault(); run(() => submitDailyDoubleWager(room.code, uid, Number(wager)))
        }}>
          <label>Your wager (maximum ${dailyMaximum.toLocaleString()})
            <input type="number" min="0" max={dailyMaximum} step="1" value={wager} onChange={(event) => setWager(event.target.value)} inputMode="numeric" />
          </label>
          <button type="submit">Lock Wager</button>
        </form> : <p className="jeopardy-status">Waiting for the Daily Double wager…</p>}
      </> : <>
        <h2 className="jeopardy-clue-text">{clue.prompt}</h2>
        {current.dailyDouble && <p className="jeopardy-daily-wager">Wager: ${Number(current.wager || 0).toLocaleString()}</p>}

        {!current.dailyDouble && current.stage === 'clue' && <>
          {current.buzzOpen && room.players?.[uid] && !current.lockedOut?.[uid] && <button className="jeopardy-buzzer" onClick={() => run(() => buzzJeopardy(room.code, uid))}>BUZZ</button>}
          {!current.buzzOpen && hosted && isHost && <button className="jeopardy-open-buzzers" onClick={() => run(() => openJeopardyBuzzers(room.code, uid))}>Open Buzzers</button>}
          {!current.buzzOpen && !(hosted && isHost) && <p className="jeopardy-status">The buzzers are closed.</p>}
          {current.buzzOpen && (!room.players?.[uid] || current.lockedOut?.[uid]) && <p className="jeopardy-status">Buzzers are open for the remaining contestants.</p>}
        </>}

        {current.stage === 'answering' && <div className="jeopardy-answering">
          <h3>{answerer?.name || 'Contestant'} buzzed first!</h3>
          {hosted && isHost && <div className="jeopardy-correct-response"><span>Accepted response</span><strong>{clue.response}</strong></div>}
          {!hosted && isAnswerer && !answerRevealed && <button onClick={() => setAnswerRevealed(true)}>Reveal Correct Response</button>}
          {!hosted && isAnswerer && answerRevealed && <div className="jeopardy-correct-response"><span>Correct response</span><strong>{clue.response}</strong></div>}
          {mayJudge && (hosted || answerRevealed) && <div className="jeopardy-judge-actions">
            <button className="is-correct" onClick={() => { playJeopardySound('correct', soundEnabled); run(() => judgeJeopardyAnswer(room.code, uid, true)) }}>Correct</button>
            <button className="is-wrong" onClick={() => { playJeopardySound('wrong', soundEnabled); run(() => judgeJeopardyAnswer(room.code, uid, false)) }}>Incorrect</button>
          </div>}
          {!mayJudge && <p className="jeopardy-status">Waiting for the ruling…</p>}
        </div>}
      </>}
      {!current.dailyDouble && ((hosted && isHost) || (!hosted && room.players?.[uid])) && current.stage !== 'answering' && <button className="jeopardy-no-answer" onClick={() => run(() => closeJeopardyClue(room.code, uid))}>Close Clue · No Correct Response</button>}
    </section>
  </div>
}

function FinalJeopardy({ room, uid, run }) {
  const [wager, setWager] = useState('')
  const [answer, setAnswer] = useState('')
  const game = room.game
  const board = getJeopardyBoard(game.boardId)
  const allPlayers = Object.values(room.players || {}).filter(Boolean).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))
  const players = allPlayers.filter((player) => Number(game.scores?.[player.id] || 0) > 0)
  const ownSubmission = game.final?.submissions?.[uid]
  const allWagered = players.every((player) => game.final?.submissions?.[player.id])
  const allAnswered = players.every((player) => game.final?.submissions?.[player.id]?.answer)
  const hosted = room.controlMode === 'hosted'
  const isHost = uid === room.hostId

  if (game.phase === 'final-wager') return <section className="jeopardy-final">
    <p className="jeopardy-clue-kicker">FINAL JEOPARDY</p>
    <h1>{board.final.category}</h1>
    <p>Submit your wager privately. The clue appears after every wager is locked.</p>
    {!players.some((player) => player.id === uid) && room.players?.[uid] && <p className="jeopardy-status">Contestants must have a positive score to play Final Jeopardy.</p>}
    {room.players?.[uid] && !ownSubmission && <form className="jeopardy-final-form" onSubmit={(event) => {
      event.preventDefault(); run(() => submitFinalWager(room.code, uid, Number(wager)))
    }}>
      <label>Wager (maximum ${Math.max(0, Number(game.scores?.[uid] || 0)).toLocaleString()})
        <input type="number" min="0" max={Math.max(0, Number(game.scores?.[uid] || 0))} value={wager} onChange={(event) => setWager(event.target.value)} inputMode="numeric" />
      </label>
      <button type="submit">Lock Final Wager</button>
    </form>}
    {ownSubmission && <p className="jeopardy-locked">✓ Your Final Jeopardy wager is locked.</p>}
    <div className="jeopardy-submission-list">{players.map((player) => <span className={game.final?.submissions?.[player.id] ? 'is-ready' : ''} key={player.id}>{player.name}</span>)}</div>
    {isHost && <button disabled={!allWagered} onClick={() => run(() => revealFinalClue(room.code, uid))}>Reveal Final Jeopardy Clue</button>}
    {!isHost && <p className="jeopardy-status">{allWagered ? 'Waiting for the room creator to reveal the clue.' : 'Waiting for every contestant.'}</p>}
  </section>

  if (game.phase === 'final-answer') return <section className="jeopardy-final">
    <p className="jeopardy-clue-kicker">FINAL JEOPARDY</p><h1>{board.final.category}</h1>
    <h2 className="jeopardy-final-clue">{board.final.prompt}</h2>
    {room.players?.[uid] && !ownSubmission?.answer && <form className="jeopardy-final-form" onSubmit={(event) => {
      event.preventDefault(); run(() => submitFinalAnswer(room.code, uid, answer))
    }}><label>Your response<textarea value={answer} maxLength={180} onChange={(event) => setAnswer(event.target.value)} /></label><button type="submit">Lock Final Response</button></form>}
    {ownSubmission?.answer && <p className="jeopardy-locked">✓ Your response is locked.</p>}
    <div className="jeopardy-submission-list">{players.map((player) => <span className={game.final?.submissions?.[player.id]?.answer ? 'is-ready' : ''} key={player.id}>{player.name}</span>)}</div>
    {isHost && <button disabled={!allAnswered} onClick={() => run(() => revealFinalJeopardy(room.code, uid))}>Reveal All Responses</button>}
    {!isHost && <p className="jeopardy-status">Waiting for every response…</p>}
  </section>

  return <section className="jeopardy-final">
    <p className="jeopardy-clue-kicker">FINAL JEOPARDY</p>
    <h1>{board.final.category}</h1>
    <h2 className="jeopardy-final-clue">{board.final.prompt}</h2>
    <div className="jeopardy-correct-response"><span>Correct response</span><strong>{board.final.response}</strong></div>
    <div className="jeopardy-final-responses">{players.map((player) => {
      const submission = game.final?.submissions?.[player.id]
      const resolved = game.final?.resolved?.[player.id]
      const mayJudge = hosted ? isHost : uid === player.id
      return <article key={player.id} className={resolved === true ? 'is-correct' : resolved === false ? 'is-wrong' : ''}>
        <h3>{player.name}</h3><p>“{submission?.answer}”</p><strong>Wager: ${Number(submission?.wager || 0).toLocaleString()}</strong>
        {resolved === true && <span>Correct</span>}{resolved === false && <span>Incorrect</span>}
        {resolved === undefined && mayJudge && <div className="jeopardy-judge-actions">
          <button className="is-correct" onClick={() => run(() => judgeFinalJeopardy(room.code, uid, player.id, true))}>Correct</button>
          <button className="is-wrong" onClick={() => run(() => judgeFinalJeopardy(room.code, uid, player.id, false))}>Incorrect</button>
        </div>}
      </article>
    })}</div>
  </section>
}

export default function JeopardyMode({ onBack }) {
  const [screen, setScreen] = useState('home')
  const [uid, setUid] = useState('')
  const [code, setCode] = useState('')
  const [room, setRoom] = useState(null)
  const [name, setName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [controlMode, setControlMode] = useState('hosted')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [restoring, setRestoring] = useState(true)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const previousBuzz = useRef('')

  useEffect(() => {
    let active = true
    initializeOnlineIdentity().then((id) => {
      if (!active) return
      setUid(id)
      const session = readSession()
      if (session?.uid === id && session.code) setCode(session.code)
    }).catch((cause) => active && setError(cause.message || 'Could not connect to online play.'))
      .finally(() => active && setRestoring(false))
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!code || !uid) return undefined
    return listenToJeopardyRoom(code, (next) => {
      if (!next) { clearSession(); setCode(''); setRoom(null); setScreen('home'); setError('That Jeopardy room is no longer available.'); return }
      const isHost = next.hostId === uid
      if (!isHost && !next.players?.[uid]) { clearSession(); setCode(''); setRoom(null); setScreen('home'); setError('You are no longer in that room.'); return }
      next.code = code
      setRoom(next); saveSession(code, uid)
    }, (cause) => setError(cause.message || 'Connection interrupted.'))
  }, [code, uid])

  const buzzWinner = room?.game?.current?.buzzWinnerId || ''
  useEffect(() => {
    if (buzzWinner && buzzWinner !== previousBuzz.current) playJeopardySound('buzz', soundEnabled)
    previousBuzz.current = buzzWinner
  }, [buzzWinner, soundEnabled])

  const isHost = room?.hostId === uid
  const players = useMemo(() => Object.values(room?.players || {}).filter(Boolean).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)), [room])

  async function run(action) {
    if (busy) return
    setBusy(true); setError('')
    try { await action() } catch (cause) { setError(cause.message || 'Please try again.') }
    finally { setBusy(false) }
  }

  async function create(event) {
    event.preventDefault()
    await run(async () => { const nextCode = await createJeopardyRoom(name, controlMode); setCode(nextCode); setScreen('room') })
  }

  async function join(event) {
    event.preventDefault()
    await run(async () => { const nextCode = await joinJeopardyRoom(joinCode, name); setCode(nextCode); setScreen('room') })
  }

  async function leave() {
    if (!code) { setScreen('home'); return }
    if (!window.confirm(isHost ? 'Close this Jeopardy room for everyone?' : 'Leave this Jeopardy room?')) return
    await run(async () => {
      await leaveJeopardyRoom(code, uid)
      clearSession(); setRoom(null); setCode(''); setScreen('home')
    })
  }

  const errorBox = error && <p className="jeopardy-error" role="alert">{error}</p>
  if (restoring || (code && !room)) return <main className="jeopardy-app"><h1>Reconnecting to Jeopardy…</h1>{errorBox}<button onClick={() => { clearSession(); setCode(''); setRestoring(false) }}>Back</button></main>

  if (!code && (screen === 'create' || screen === 'join')) {
    const creating = screen === 'create'
    return <main className="jeopardy-app jeopardy-entry"><button className="jeopardy-back" onClick={() => { setScreen('home'); setError('') }}>← Back</button>
      <p className="jeopardy-eyebrow">Rocket League Jeopardy</p><h1>{creating ? 'Create a Room' : 'Join a Room'}</h1>
      <form className="jeopardy-room-form" onSubmit={creating ? create : join}>
        <label>Your name<input value={name} maxLength={20} autoComplete="nickname" onChange={(event) => setName(event.target.value)} required /></label>
        {!creating && <label>Room code<input value={joinCode} maxLength={8} autoCapitalize="characters" onChange={(event) => setJoinCode(event.target.value.toUpperCase())} required /></label>}
        {creating && <fieldset><legend>Who runs the game?</legend>
          <label className={controlMode === 'hosted' ? 'is-selected' : ''}><input type="radio" name="control" value="hosted" checked={controlMode === 'hosted'} onChange={() => setControlMode('hosted')} /><strong>Hosted</strong><span>You are the judge and control rulings. You do not compete.</span></label>
          <label className={controlMode === 'autonomous' ? 'is-selected' : ''}><input type="radio" name="control" value="autonomous" checked={controlMode === 'autonomous'} onChange={() => setControlMode('autonomous')} /><strong>Autonomous</strong><span>You play too. Buzzer winners honestly self-report correct or incorrect.</span></label>
        </fieldset>}
        {errorBox}<button disabled={busy || !uid} type="submit">{busy ? 'Please wait…' : creating ? 'Create Jeopardy Room' : 'Join Jeopardy Room'}</button>
      </form>
    </main>
  }

  if (!code) return <main className="jeopardy-app jeopardy-entry"><button className="jeopardy-back" onClick={onBack}>← Main Menu</button>
    <p className="jeopardy-eyebrow">Mock playable layout</p><h1>Rocket League Jeopardy</h1>
    <p className="jeopardy-lead">Synchronized boards, buzzers, Daily Doubles, Double Jeopardy, and Final Jeopardy.</p>
    {errorBox}<div className="jeopardy-entry-actions"><button onClick={() => setScreen('create')}>Create Room</button><button onClick={() => setScreen('join')}>Join Room</button></div>
  </main>

  if (room.status === 'lobby') return <main className="jeopardy-app jeopardy-lobby">
    <header className="jeopardy-topbar"><button onClick={leave}>← {isHost ? 'Close Room' : 'Leave Room'}</button><button onClick={() => setSoundEnabled((value) => !value)}>{soundEnabled ? '🔊 Sound On' : '🔇 Sound Off'}</button></header>
    <p className="jeopardy-eyebrow">Room Code</p><h1 className="jeopardy-room-code">{code}</h1>
    <p>{room.controlMode === 'hosted' ? `${room.hostName} is the judge.` : `${room.hostName} created an autonomous game.`}</p>
    <section className="jeopardy-lobby-grid"><div><h2>Contestants · {players.length}/4</h2><div className="jeopardy-player-list">{players.map((player, index) => <div key={player.id}><span>P{index + 1}</span><strong>{player.name}</strong>{player.id === uid && <small>You</small>}</div>)}</div></div>
      <div><h2>Choose a Question Board</h2><div className="jeopardy-board-picker">{JEOPARDY_BOARDS.map((board) => {
        const used = Boolean(room.usedBoards?.[board.id]); const selected = room.selectedBoardId === board.id
        return <button className={selected ? 'is-selected' : ''} disabled={!isHost || used} key={board.id} onClick={() => run(() => selectJeopardyBoard(code, uid, board.id))}>
          <strong>{board.name}</strong><span>{used ? 'Already played' : board.description}</span>{selected && !used && <small>Selected</small>}
        </button>})}</div></div>
    </section>
    {errorBox}<div className="jeopardy-lobby-action">{isHost ? <button disabled={busy || !room.selectedBoardId || players.length < 2} onClick={() => run(() => startJeopardyGame(code, uid))}>Start {getJeopardyBoard(room.selectedBoardId)?.name || 'Jeopardy'}</button> : <p>Waiting for the room creator to start…</p>}</div>
  </main>

  const game = room.game
  if (!game) return <main className="jeopardy-app"><h1>Loading game…</h1>{errorBox}</main>

  if (game.phase === 'complete') {
    const standings = players.map((player) => ({ ...player, score: Number(game.scores?.[player.id] || 0) })).sort((a, b) => b.score - a.score)
    const winners = standings.filter((player) => player.score === standings[0]?.score)
    return <main className="jeopardy-app jeopardy-results"><header className="jeopardy-topbar"><button onClick={leave}>← Leave Game</button><button onClick={() => setSoundEnabled((value) => !value)}>{soundEnabled ? '🔊 Sound On' : '🔇 Sound Off'}</button></header>
      <p className="jeopardy-eyebrow">Final Scores</p><h1>{winners.length > 1 ? `${winners.map((player) => player.name).join(' & ')} tie!` : `${standings[0]?.name} wins!`}</h1><div className="jeopardy-standings">{standings.map((player, index) => <div key={player.id}><span>#{index + 1}</span><strong>{player.name}</strong><b>${player.score.toLocaleString()}</b></div>)}</div>
      {isHost && <button onClick={() => run(() => returnJeopardyToLobby(code, uid))}>Choose Another Unused Board</button>}{errorBox}
    </main>
  }

  const roundComplete = game.phase === 'board' && !game.current && Object.values(game.clueStates || {}).every((status) => status === 'used')
  return <main className="jeopardy-app jeopardy-game">
    <header className="jeopardy-topbar"><button onClick={leave}>← Leave</button><span>{code}</span><button onClick={() => setSoundEnabled((value) => !value)}>{soundEnabled ? '🔊' : '🔇'}</button></header>
    <PlayerScores room={room} uid={uid} />
    {game.phase === 'board' && <JeopardyBoard room={room} uid={uid} run={run} />}
    {game.current && <CurrentClue room={room} uid={uid} run={run} soundEnabled={soundEnabled} />}
    {roundComplete && <div className="jeopardy-round-complete"><h2>{game.roundId === 'normal' ? 'Jeopardy Round Complete' : 'Double Jeopardy Complete'}</h2>{isHost ? <button onClick={() => run(() => advanceJeopardyRound(code, uid))}>{game.roundId === 'normal' ? 'Start Double Jeopardy' : 'Start Final Jeopardy'}</button> : <p>Waiting for the room creator…</p>}</div>}
    {(game.phase === 'final-wager' || game.phase === 'final-answer' || game.phase === 'final-reveal') && <FinalJeopardy room={room} uid={uid} run={run} />}
    {errorBox}{busy && <div className="jeopardy-syncing">Syncing…</div>}
  </main>
}

