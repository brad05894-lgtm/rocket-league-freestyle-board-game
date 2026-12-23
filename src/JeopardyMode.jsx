import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { initializeOnlineIdentity } from './onlineIdentity'
import {
  DEFAULT_JEOPARDY_SET, JEOPARDY_SETS, getJeopardySet, getJeopardyClue, jeopardyAsset,
} from './jeopardyBoards.js'
import { canBuzz, getRanking, points, roomPlayers, wagerLimit } from './jeopardyEngine.js'
import {
  buzzJeopardy, closeJeopardyRoom, createJeopardyRoom, jeopardyHostAction, jeopardyNow,
  joinJeopardyRoom, leaveJeopardyLobby, listenToDailyWager, listenToFinalReview, listenToJeopardyRoom, listenToOwnFinal, startJeopardy,
  submitJeopardyFinal, syncJeopardyClock, wagerDailyDouble,
} from './jeopardyMultiplayer.js'
import './jeopardy.css'

const SESSION_KEY = 'rocket-league-jeopardy:hosted-room'
const AUDIO_KEY = 'rocket-league-jeopardy:sound'
const readLocal = (key) => {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
function saveLocal(key, value) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch { /* A private browsing tab can still play. */ }
}

function playerName(players, id) {
  return players.find((player) => player.id === id)?.name || 'Contestant'
}

function displayError(error) {
  if (/permission.denied/i.test(error?.code || error?.message || '')) {
    return 'Firebase denied that action. Make sure the hosted Jeopardy rules from this update are published and the room is still open.'
  }
  return error?.message || 'That action could not be completed. Try again.'
}

function Button({ children, kind = 'primary', ...props }) {
  return <button type="button" className={'jq-button jq-button--' + kind} {...props}>{children}</button>
}

function Status({ children }) {
  return <p className="jq-status" role="status">{children}</p>
}

function Scores({ game, players, uid, compact = false }) {
  return (
    <div className={'jq-scores' + (compact ? ' jq-scores--compact' : '')} role="region" aria-label="Contestant scores" tabIndex={compact ? 0 : undefined}>
      {players.filter(({ id }) => Object.hasOwn(game.scores || {}, id)).map(({ id, name }) => (
        <div className={'jq-score' + (uid === id ? ' jq-score--you' : '')} key={id}>
          <span>{name}{id === uid && ' (you)'}</span>
          <strong>{points(game.scores[id])}</strong>
        </div>
      ))}
    </div>
  )
}

function Board({ game, players, isHost, busy, dispatch, overlay }) {
  const set = getJeopardySet(game.setId)
  const round = set.rounds[game.roundId]
  const boardOnly = !overlay
  const result = game.notice
  return (
    <section className="jq-board" aria-hidden={overlay || undefined} inert={overlay ? true : undefined}>
      <header className="jq-board-head">
        <div>
          <p className="jq-eyebrow">{set.title}</p>
          <h1>{round.title}</h1>
        </div>
      </header>
      {boardOnly && result && <p className="jq-result-note" aria-live="polite">
        {result.noAnswer ? (result.delta ? 'No response. ' + playerName(players, result.uid) + ' loses ' + points(-result.delta) + '.' : 'No correct response.') :
          playerName(players, result.uid) + (result.correct ? ' was correct' : ' was incorrect') + (result.delta ? ' · ' + (result.delta > 0 ? '+' : '') + points(result.delta) : '')}
      </p>}
      <div className="jq-board-grid" style={{ '--jq-columns': round.categories.length }}>
        {round.categories.map((category) => (
          <div className="jq-column" key={category.id}>
            <h2>{category.title}</h2>
            {category.clues.map((tile) => {
              const used = Boolean(game.used?.[tile.id])
              const label = category.title + ' for ' + points(tile.value)
              return isHost ? (
                <button key={tile.id} type="button" data-clue-id={tile.id} className="jq-tile"
                  disabled={!boardOnly || busy || used} aria-label={label + (used ? ' (played)' : '')}
                  data-used={used} onClick={() => dispatch('pick', { id: tile.id })}>
                  {used ? '—' : points(tile.value)}
                </button>
              ) : (
                <div key={tile.id} data-clue-id={tile.id} className="jq-tile"
                  aria-label={label + (used ? ' (played)' : '')} data-used={used}>{used ? '—' : points(tile.value)}</div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}

function Countdown({ deadline, onExpire, onElapsed }) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((deadline - jeopardyNow()) / 1000)))
  useEffect(() => {
    const sync = () => setSeconds(Math.max(0, Math.ceil((deadline - jeopardyNow()) / 1000)))
    sync()
    const timer = setInterval(sync, 90)
    return () => clearInterval(timer)
  }, [deadline])

  useEffect(() => {
    // On reconnect a new-render clock may initially read zero from the previous window.
    if (!seconds && jeopardyNow() >= deadline) {
      onElapsed()
      onExpire()
    }
  }, [deadline, onElapsed, onExpire, seconds])

  return <span className={'jq-timer' + (!seconds ? ' jq-timer--elapsed' : '')} aria-label={seconds ? seconds + ' seconds remaining' : 'Time is up'}>{seconds ? seconds + 's' : 'Time’s up'}</span>
}

function WagerForm({ limit, busy, onSubmit, saved, label = 'Lock wager' }) {
  const [wager, setWager] = useState('')
  return (
    <form className="jq-form jq-form--inline" onSubmit={(event) => { event.preventDefault(); onSubmit(wager) }}>
      <label>
        Your wager · up to {points(limit)}
        <input required inputMode="numeric" pattern="[0-9]+" placeholder="0" maxLength={9}
          value={wager} onChange={(event) => setWager(event.target.value)} />
      </label>
      <button className="jq-button jq-button--gold" type="submit" disabled={busy}>{label}</button>
      {saved != null && <p aria-live="polite">Your saved wager: <strong>{points(saved)}</strong></p>}
    </form>
  )
}

function HostAnswer({ response }) {
  return (
    <aside className="jq-host-note" aria-label="Host answer">
      <span className="jq-eyebrow">Host only · accepted response</span>
      <strong>{response || 'Loading answer key…'}</strong>
    </aside>
  )
}

function ClueStage({ code, game, players, uid, isHost, busy, error, keyData, dispatch, onBuzz, onDailyWager }) {
  const current = game.current
  const clue = getJeopardyClue(game.roundId, current.id, game.setId)
  const overlayRef = useRef(null)
  const [elapsedWindow, setElapsedWindow] = useState(null)
  const [wagerView, setWagerView] = useState(null)
  const [wagerError, setWagerError] = useState('')
  const official = isHost ? keyData?.HOST_ANSWERS[current.id] : undefined
  const photo = clue.visual ? official : undefined
  const allowResolution = !clue.visual || Boolean(photo?.image)
  const buzzed = current.stage === 'open' && game.buzz?.window === current.window ? game.buzz?.uid : null
  const isChooser = current.chooserId === uid
  const stage = current.stage
  const daily = current.daily
  const pending = current.tie ? 'Tiebreaker' : points(clue.value)
  const elapsed = current.window != null && elapsedWindow === current.window
  const wagerLocked = Boolean(game.dailyReady || game.dailyWager)
  const wagerId = game.runId + ':' + current.id + ':' + current.chooserId
  const showPrivateWager = daily && current.chooserId && game.dailyReady && (isHost || isChooser)
  const privateWager = showPrivateWager && wagerView?.id === wagerId ? wagerView.amount : null

  useLayoutEffect(() => {
    const panel = overlayRef.current
    const tile = Array.from(document.querySelectorAll('[data-clue-id]')).find((item) => item.dataset.clueId === current.id)
    if (!panel || !tile) return
    const bounds = tile.getBoundingClientRect()
    const width = panel.offsetWidth
    const height = panel.offsetHeight
    if (!width || !height) return
    panel.style.setProperty('--jq-dx', (bounds.left + bounds.width / 2 - width / 2) + 'px')
    panel.style.setProperty('--jq-dy', (bounds.top + bounds.height / 2 - height / 2) + 'px')
    panel.style.setProperty('--jq-sx', Math.max(0.025, bounds.width / width))
    panel.style.setProperty('--jq-sy', Math.max(0.035, bounds.height / height))
  }, [current.id])
  useEffect(() => {
    if (clue.visual) {
      const preload = new Image()
      preload.src = jeopardyAsset(clue.visual)
    }
  }, [clue.visual])
  useEffect(() => {
    if (!showPrivateWager) return undefined
    return listenToDailyWager(code, game,
      (amount) => { setWagerView({ id: wagerId, amount }); setWagerError('') },
      (reason) => setWagerError(displayError(reason)))
  }, [code, showPrivateWager, wagerId])

  const onExpire = useCallback(() => {
    if (isHost && !busy && allowResolution) dispatch('expire', { ...(photo ? { photo } : {}), buzzWindow: current.window }, true)
  }, [allowResolution, busy, current.window, dispatch, isHost, photo])
  const requestEnd = () => dispatch('end-clue', { ...(photo ? { photo } : {}), buzzWindow: current.window ?? null })
  const markElapsed = useCallback(() => setElapsedWindow(current.window), [current.window])

  const face = stage === 'reading' || stage === 'open'
  let message = ''
  if (stage === 'reading') message = 'Buzzers are locked while the host reads.'
  if (stage === 'open') {
    if (buzzed) {
      message = buzzed === uid
        ? 'You buzzed first. Say your response out loud.'
        : playerName(players, buzzed) + ' buzzed first.'
    } else if (!isHost && current.locked?.[uid]) {
      message = 'You’ve already tried this clue.'
    } else if (daily && !isChooser) {
      message = 'Only ' + playerName(players, current.chooserId) + ' can answer this Daily Double.'
    } else if (current.tie && !game.tied?.[uid] && !isHost) {
      message = 'Only the contestants tied for first can buzz.'
    } else {
      message = 'Buzzers are open.'
    }
  }
  const followThrough = current.tie ? 'Back to standings' : 'Back to board'
  const outcome = game.notice?.correct
    ? playerName(players, game.notice.uid) + ' got it right.'
    : daily && game.notice?.uid ? playerName(players, game.notice.uid) + ' lost the wager.' : 'No correct response.'
  return (
    <article ref={overlayRef} className={'jq-stage' + (daily ? ' jq-stage--daily' : '')}
      data-stage={stage} aria-label={stage === 'value' ? 'Selected clue' : 'Jeopardy clue'}>
      <div className="jq-stage-inner">
        <div className="jq-stage-top">
          <span className="jq-eyebrow">{clue.category || clue.title}</span>
          {face && <strong>{daily ? 'Daily Double' : pending}</strong>}
        </div>
        {stage === 'value' && (
          <div className="jq-value-face">
            <p><strong>{pending}</strong></p>
            <Status>{isHost ? 'Ready when you are.' : 'Waiting for the host to flip the tile.'}</Status>
            {isHost && <Button kind="gold" disabled={busy} onClick={() => dispatch('flip')}>Flip tile</Button>}
          </div>
        )}
        {stage === 'daily-wager' && (
          <div className="jq-daily-face">
            <h1>Daily Double</h1>
            {current.chooserId && <p><strong>{playerName(players, current.chooserId)}</strong> is the only contestant who can answer.</p>}
            {isHost && !wagerLocked && (
              <label className="jq-picker">
                Who picked this Daily Double?
                <select value={current.chooserId || ''} disabled={busy} onChange={(event) => dispatch('choose-daily-contestant', { uid: event.target.value })}>
                  <option value="" disabled>Choose a contestant</option>
                  {players.filter(({ id }) => Object.hasOwn(game.scores, id)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            {isChooser && !wagerLocked && <WagerForm limit={wagerLimit(game.scores[uid])} busy={busy} onSubmit={onDailyWager} />}
            {wagerLocked && <Status>Wager locked{privateWager != null ? <>: <strong>{points(privateWager)}</strong></> : '.'}</Status>}
            {!isChooser && !wagerLocked && (current.chooserId
              ? <Status>Waiting for the wager.</Status>
              : !isHost && <Status>The host will choose who plays this Daily Double.</Status>)}
            {isHost && <div className="jq-actions">
              <Button kind="gold" disabled={busy || !wagerLocked} onClick={() => dispatch('show-daily')}>Show clue</Button>
              <Button kind="plain" disabled={busy || !allowResolution} onClick={requestEnd}>End clue early</Button>
            </div>}
          </div>
        )}
        {face && (
          <>
            <div className={'jq-clue-face' + (clue.visual ? ' jq-clue-face--visual' : '')} key={current.id}>
              {clue.visual
                ? <img className="jq-car-photo" alt="Silhouette of an unknown Rocket League car" src={jeopardyAsset(clue.visual)} fetchPriority="high" />
                : <h1>{clue.prompt}</h1>}
            </div>
            <div className="jq-clue-controls">
              <Status>{message}</Status>
              {game.notice?.correct === false && !buzzed && <p className="jq-result-note">{playerName(players, game.notice.uid)} missed{game.notice.delta ? ' · ' + points(game.notice.delta) : ''}.</p>}
              {stage === 'open' && !buzzed && <Countdown key={current.window} deadline={current.deadline} onExpire={onExpire} onElapsed={markElapsed} />}
              {!isHost && stage === 'open' && !buzzed && canBuzz(game, uid) && (
                <Button kind="buzz" disabled={busy || elapsed} onClick={onBuzz}>Buzz in</Button>
              )}
              {isHost && <div className="jq-actions">
                {stage === 'reading' && <Button kind="gold" disabled={busy} onClick={() => dispatch('open-buzz')}>Unlock buzzers</Button>}
                {buzzed ? (
                  <>
                    <Button kind="right" disabled={busy || !allowResolution} onClick={() => dispatch('judge', { uid: buzzed, correct: true, ...(photo ? { photo } : {}) })}>Correct</Button>
                    <Button kind="wrong" disabled={busy || !allowResolution} onClick={() => dispatch('judge', { uid: buzzed, correct: false, ...(photo ? { photo } : {}) })}>Incorrect</Button>
                  </>
                ) : (
                  <Button kind="plain" disabled={busy || !allowResolution} onClick={requestEnd}>End clue early</Button>
                )}
              </div>}
              {isHost && <HostAnswer response={official?.response} />}
            </div>
          </>
        )}
        {stage === 'resolved' && (
          <div className="jq-resolution">
            <p className="jq-eyebrow">Clue closed</p>
            <h1>{clue.prompt}</h1>
            <Status>{outcome}</Status>
            {isHost && <HostAnswer response={official?.response} />}
            {isHost ? <Button kind="gold" disabled={busy} onClick={() => dispatch('finish-reveal')}>{followThrough}</Button>
              : <Status>Waiting for the host.</Status>}
          </div>
        )}
        {stage === 'reveal' && (
          <div className="jq-photo-reveal">
            <p className="jq-eyebrow">Car reveal</p>
            <img className="jq-car-photo" alt={current.photo.response} src={jeopardyAsset(current.photo.image)} />
            <h1>{current.photo.response}</h1>
            <Status>{outcome}</Status>
            {isHost ? <Button kind="gold" disabled={busy} onClick={() => dispatch('finish-reveal')}>{followThrough}</Button> : <Status>Waiting for the host.</Status>}
          </div>
        )}
        {(error || wagerError) && <p className="jq-error" role="alert">{error || wagerError}</p>}
        <Scores game={game} players={players} uid={uid} compact />
      </div>
    </article>
  )
}

function FinalReview({ game, room, code, players, isHost, keyData, busy, dispatch }) {
  const final = getJeopardySet(game.setId).final
  const [review, setReview] = useState(null)
  const [viewError, setViewError] = useState('')
  const runId = game.runId
  const presentation = game.finalPresentation || { step: 'intro' }
  const finalists = getRanking(game, players).reverse()
  const official = keyData?.FINAL_ANSWER
  const closest = final.scoring === 'closest'
  const { step, index, uid: contestantId, response } = presentation
  const rulings = game.finalRulings || {}
  const allRuled = review && finalists.every(({ id }) => !review[id]?.answer?.trim() || Object.hasOwn(rulings, id))

  useEffect(() => {
    if (!isHost || step !== 'answer') return undefined
    return listenToFinalReview(code, room, (entries) => { setReview(entries); setViewError('') },
      (error) => setViewError(displayError(error)))
  }, [code, isHost, runId, step])

  return (
      <section className="jq-phase jq-final">
        <p className="jq-eyebrow">Final Jeopardy</p>
        {step === 'intro' && (
          <>
            <div className="jq-final-card" key="intro">
              <h1>Responses locked</h1>
              <p>Responses will be revealed one at a time. Wagers stay private.</p>
            </div>
            {isHost ? <Button kind="gold" disabled={busy} onClick={() => dispatch('final-begin-reveal')}>Start reveal</Button>
              : <Status>Waiting for the host.</Status>}
          </>
        )}
        {['hidden', 'shown'].includes(step) && (
          <>
            <div className="jq-final-card" key={contestantId}>
              <p className="jq-eyebrow">Response {index + 1} of {finalists.length}</p>
              <h1>{playerName(players, contestantId)}</h1>
              {step === 'shown'
                ? <p className="jq-final-revealed" aria-live="polite">{response || 'No response submitted'}</p>
                : <p>Response is hidden.</p>}
            </div>
            {isHost ? step === 'hidden'
              ? <Button kind="gold" disabled={busy} onClick={() => dispatch('final-show-response')}>Reveal response</Button>
              : <Button kind="gold" disabled={busy || (index + 1 >= finalists.length && !official)}
                  onClick={() => dispatch('final-next-response', { finalResponse: official?.response })}>
                  {index + 1 < finalists.length ? 'Next contestant' : 'Show final answer'}
                </Button>
              : <Status>Waiting for the host.</Status>}
          </>
        )}
        {step === 'answer' && (
          <>
            <div className="jq-final-card jq-final-card--answer" key="answer">
              <p className="jq-eyebrow">The answer</p>
              <h1>{game.finalReveal}</h1>
            </div>
            {isHost ? (
              <>
                <p>{closest ? 'Mark the closest response or responses and mark the rest incorrect. If no answer is valid, mark all incorrect.'
                  : 'Mark each submitted response correct or incorrect.'}</p>
                {official?.sourceUrl && <a className="jq-source" href={official.sourceUrl} target="_blank" rel="noreferrer">Answer source</a>}
                {review ? (
                  <div className="jq-review">
                    {finalists.map(({ id, name }) => {
                      const answer = review[id]?.answer?.trim()
                      const label = closest ? 'Closest' : 'Correct'
                      return (
                        <div className="jq-review-row" key={id}>
                          <strong>{name}</strong>
                          <span>{answer || 'No response'}</span>
                          {answer ? (
                            <div className="jq-actions jq-rulings" role="group" aria-label={'Ruling for ' + name}>
                              <Button kind={rulings[id] === true ? 'right' : 'plain'} aria-pressed={rulings[id] === true}
                                disabled={busy} onClick={() => dispatch('final-rule', { uid: id, correct: true })}>{label}</Button>
                              <Button kind={rulings[id] === false ? 'wrong' : 'plain'} aria-pressed={rulings[id] === false}
                                disabled={busy} onClick={() => dispatch('final-rule', { uid: id, correct: false })}>Incorrect</Button>
                            </div>
                          ) : <span className="jq-muted">Wager lost if placed</span>}
                        </div>
                      )
                    })}
                  </div>
                ) : <Status>Loading submitted responses…</Status>}
                <Button kind="gold" disabled={!allRuled || busy} onClick={() => dispatch('final-score')}>
                  Score Final and show standings
                </Button>
              </>
            ) : <Status>The host is judging the responses.</Status>}
          </>
        )}
        {viewError && <p className="jq-error" role="alert">{viewError}</p>}
      </section>
  )
}

function FinalStage({ game, room, code, players, uid, isHost, busy, run, dispatch }) {
  const final = getJeopardySet(game.setId).final
  const [own, setOwn] = useState({})
  const [response, setResponse] = useState('')
  const [viewError, setViewError] = useState('')
  const runId = game.runId
  const wagerStage = game.phase === 'final-wager'

  useEffect(() => {
    if (isHost || !Object.hasOwn(game.scores, uid)) return undefined
    return listenToOwnFinal(code, runId, uid, setOwn, (error) => setViewError(displayError(error)))
  }, [code, isHost, runId, uid])

  const field = wagerStage ? 'wager' : 'answer'
  const confirmed = players.filter(({ id }) => room.ready?.[id]?.[field]).length
  return (
    <section className="jq-phase jq-final">
      <p className="jq-eyebrow">Final Jeopardy</p>
      <h1>{final.category}</h1>
      {wagerStage ? (
        <p>Wager privately before the clue appears. You can say what you claim to have wagered aloud.</p>
      ) : (
        <p className="jq-final-clue">{final.prompt}</p>
      )}
      {isHost ? (
        <>
          <Status>{confirmed} of {players.length} {wagerStage ? 'wagers' : 'responses'} submitted</Status>
          <p>{wagerStage ? 'Open the clue when everyone has had a chance to wager. Without a submission, the wager is $0.' : 'There’s no timer. Close submissions when you’re ready to start revealing responses.'}</p>
          <Button kind="gold" disabled={busy}
            onClick={() => dispatch(wagerStage ? 'final-open' : 'final-review')}>
            {wagerStage ? 'Lock wagers and show clue' : 'Lock responses'}
          </Button>
        </>
      ) : !Object.hasOwn(game.scores, uid) ? (
        <Status>You’re watching Final Jeopardy.</Status>
      ) : wagerStage ? (
        <WagerForm limit={wagerLimit(game.scores[uid])} busy={busy} saved={own.wager}
          label={own.wager == null ? 'Save private wager' : 'Update private wager'}
          onSubmit={(value) => run(() => submitJeopardyFinal(code, game, 'wager', value))} />
      ) : (
        <form className="jq-form jq-form--inline" onSubmit={(event) => { event.preventDefault(); run(() => submitJeopardyFinal(code, game, 'answer', response)) }}>
          <label>
            Your response
            <input required maxLength={80} placeholder="Enter your response" value={response}
              onChange={(event) => setResponse(event.target.value)} />
          </label>
          <button type="submit" className="jq-button jq-button--gold" disabled={busy}>{own.answer ? 'Update answer' : 'Submit answer'}</button>
          <p aria-live="polite">{own.answer ? 'Saved response: ' + own.answer : 'Responses stay private until the reveal.'} Your locked wager: {points(own.wager ?? 0)}.</p>
        </form>
      )}
      {viewError && <p className="jq-error" role="alert">{viewError}</p>}
    </section>
  )
}

function Results({ game, players, isHost, uid, busy, dispatch, onBack }) {
  const ranking = getRanking(game, players)
  const ties = game.phase === 'ties'
  const leading = ranking.filter((player) => ties ? game.tied?.[player.id] : player.winner)
  const available = getJeopardySet(game.setId).backups.filter(({ id }) => !game.backupsUsed?.[id])
  return (
    <section className="jq-phase jq-results">
      <p className="jq-eyebrow">{ties ? 'Final scores' : 'Game complete'}</p>
      <h1>{ties ? 'Tie for first' : leading.map(({ name }) => name).join(' & ')}</h1>
      <p>{ties ? leading.map(({ name }) => name).join(' & ') + ' finished with the same score.' : leading.length > 1 ? 'Jeopardy co-winners' : 'Jeopardy winner'}</p>
      {game.finalReveal && <p>Final Jeopardy answer: <strong>{game.finalReveal}</strong></p>}
      <ol className="jq-ranking">
        {ranking.map(({ id, name, score, rank, winner }) => (
          <li key={id} className={winner ? 'jq-winner' : undefined}>
            <span>{rank}.</span><strong>{name}{id === uid ? ' (you)' : ''}</strong><b>{points(score)}</b>
          </li>
        ))}
      </ol>
      {ties && isHost && (
        <>
          <p>Only the contestants tied for first can answer a tiebreaker. A correct response wins without changing scores.</p>
          <div className="jq-actions">
            {available.map(({ id, title }) => <Button key={id} disabled={busy} onClick={() => dispatch('pick-tiebreak', { id })}>{title} tiebreaker</Button>)}
            <Button kind="gold" disabled={busy} onClick={() => dispatch('share-win')}>End game · shared win</Button>
          </div>
        </>
      )}
      {ties && !isHost && <Status>Waiting for the host to choose a tiebreaker or award a shared win.</Status>}
      {!ties && <Button kind="gold" disabled={busy} onClick={onBack}>Back to Main Menu</Button>}
    </section>
  )
}

function useJeopardySound(soundOn, setSoundOn, buzzWindow) {
  const audio = useRef(null)
  const previous = useRef(null)
  const unlockAudio = useCallback(() => {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    try {
      audio.current ||= new Audio()
      if (audio.current.state === 'suspended') audio.current.resume().catch(() => {})
    } catch { /* A browser may require a user gesture. */ }
  }, [])

  useEffect(() => {
    const unlock = () => { if (soundOn) unlockAudio() }
    window.addEventListener('pointerdown', unlock, { capture: true, once: true })
    window.addEventListener('keydown', unlock, { capture: true, once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }, [soundOn, unlockAudio])

  useEffect(() => {
    if (buzzWindow == null || previous.current === buzzWindow) return
    previous.current = buzzWindow
    const context = audio.current
    if (!soundOn || context?.state !== 'running') return
    try {
      const start = context.currentTime
      for (let i = 0; i < 2; i++) {
        const tone = context.createOscillator()
        const gain = context.createGain()
        const begin = start + i * 0.085
        tone.type = 'triangle'
        tone.frequency.value = i ? 880 : 550
        gain.gain.setValueAtTime(0.001, begin)
        gain.gain.exponentialRampToValueAtTime(0.15, begin + 0.013)
        gain.gain.exponentialRampToValueAtTime(0.001, begin + 0.16)
        tone.connect(gain)
        gain.connect(context.destination)
        tone.start(begin)
        tone.stop(begin + 0.17)
      }
    } catch { /* Muted or unavailable audio has no effect on the game. */ }
  }, [soundOn, buzzWindow])

  return () => {
    if (!soundOn) unlockAudio()
    setSoundOn(!soundOn)
    saveLocal(AUDIO_KEY, soundOn ? 'off' : 'on')
  }
}

export default function JeopardyMode({ onBack }) {
  const [screen, setScreen] = useState('home')
  const [code, setCode] = useState('')
  const [room, setRoom] = useState(null)
  const [uid, setUid] = useState('')
  const [name, setName] = useState('')
  const [inputCode, setInputCode] = useState('')
  const [pickedSet, setPickedSet] = useState(DEFAULT_JEOPARDY_SET)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const [hostKeys, setHostKeys] = useState(null)
  const [soundOn, setSoundOn] = useState(() => readLocal(AUDIO_KEY) !== 'off')
  const actionBusy = useRef(false)
  const expireRequest = useRef(null)
  const buzzRequest = useRef(null)
  const game = room?.game
  const set = getJeopardySet(game?.setId)
  const round = set?.rounds[game?.roundId]
  const isHost = Boolean(uid && room?.hostId === uid)
  const keyData = isHost && hostKeys?.[set?.id]
  const players = roomPlayers(room)
  const toggleSound = useJeopardySound(soundOn, setSoundOn, game?.buzz ? (game.runId + '-' + game.buzz.window) : null)

  useEffect(() => {
    let mounted = true
    initializeOnlineIdentity().then((id) => {
      if (!mounted) return
      setUid(id)
      const saved = readLocal(SESSION_KEY)
      if (/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(saved)) setCode(saved)
    }).catch((reason) => { if (mounted) setError(displayError(reason)) })
    return () => { mounted = false }
  }, [])

  useEffect(() => syncJeopardyClock(), [])

  useEffect(() => {
    if (!round) return
    for (const { visual } of round.categories.flatMap((group) => group.clues)) {
      if (!visual) continue
      const photo = new Image()
      photo.src = jeopardyAsset(visual)
    }
  }, [round])

  const leaveLocal = useCallback(() => {
    saveLocal(SESSION_KEY, '')
    setCode('')
    setRoom(null)
    setScreen('home')
    setCopyMessage('')
    setHostKeys(null)
    setPickedSet(DEFAULT_JEOPARDY_SET)
  }, [])

  useEffect(() => {
    if (!code || !uid) return undefined
    return listenToJeopardyRoom(code, (value) => {
      if (!value) {
        leaveLocal()
        setError('That Jeopardy room is closed.')
      } else if (value.hostId === uid || value.players?.[uid]) {
        setRoom(value)
      } else {
        leaveLocal()
      }
    }, (reason) => {
      leaveLocal()
      setError(displayError(reason))
    })
  }, [code, uid, leaveLocal])

  useEffect(() => {
    if (!isHost) return undefined
    let active = true
    import('./jeopardyHostKey.js').then((data) => { if (active) setHostKeys(data.HOST_KEYS) })
      .catch((reason) => { if (active) setError(displayError(reason)) })
    return () => { active = false }
  }, [isHost])

  const run = useCallback(async (operation, quiet = false) => {
    if (actionBusy.current) return false
    actionBusy.current = true
    setBusy(true)
    setError('')
    try {
      await operation()
      return true
    } catch (reason) {
      if (!quiet || !/already buzzed|game moved on|no longer available|window closed/.test(reason?.message || '')) setError(displayError(reason))
      return false
    } finally {
      actionBusy.current = false
      setBusy(false)
    }
  }, [])

  const dispatch = useCallback(async (type, extra = {}, quiet = false) => {
    const key = type === 'expire' ? game?.runId + '-' + extra.buzzWindow : null
    if (key && (expireRequest.current === key || actionBusy.current)) return
    if (key) expireRequest.current = key
    if (key && (game?.current?.window !== extra.buzzWindow || game.buzz)) {
      expireRequest.current = null
      return
    }
    await run(() => jeopardyHostAction(code, room, { type, ...extra }), quiet)
  }, [code, game, room, run])

  async function enter(event) {
    event.preventDefault()
    await run(async () => {
      const entered = screen === 'create' ? await createJeopardyRoom(name) : await joinJeopardyRoom(inputCode, name)
      saveLocal(SESSION_KEY, entered)
      setCode(entered)
    })
  }

  async function handleBack() {
    if (game?.phase === 'results') {
      leaveLocal()
      onBack?.()
      return
    }
    if (isHost && room && game?.phase !== 'results' && !window.confirm('Close this Jeopardy room for everyone?')) return
    if (isHost && room) {
      const closed = await run(async () => {
        await closeJeopardyRoom(code, room)
      })
      if (!closed) return
    } else if (game?.phase === 'lobby') {
      const left = await run(() => leaveJeopardyLobby(code, room))
      if (!left) return
    }
    leaveLocal()
    onBack?.()
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code)
      setCopyMessage('Code copied.')
    } catch {
      setCopyMessage('Select the room code to copy it.')
    }
  }

  const overlay = game?.phase === 'clue'
  const regularClue = overlay && !game.current.tie
  const intro = game?.phase === 'intro' ? round?.categories[game.introIndex] : null
  const final = ['final-wager', 'final-answer'].includes(game?.phase)
  const finalReview = game?.phase === 'final-review'
  const lobby = game?.phase === 'lobby'
  return (
    <main className="jq-app">
      <div className="jq-shell">
        <nav className={'jq-nav' + (overlay ? ' jq-nav--under-stage' : '')} aria-label="Jeopardy controls" inert={overlay ? true : undefined}>
          {screen !== 'home' && !code
            ? <Button kind="plain" onClick={() => { setScreen('home'); setError('') }}>← Back</Button>
            : <Button kind="plain" disabled={busy} onClick={handleBack}>
                {game?.phase === 'results' ? '← Main menu' : code ? isHost ? '← Close room' : lobby ? '← Leave room' : '← Leave screen' : '← Main menu'}
              </Button>}
          <Button kind="plain" aria-pressed={soundOn} onClick={toggleSound}>{soundOn ? 'Sound on' : 'Sound off'}</Button>
        </nav>
        {!code && screen === 'home' && (
          <section className="jq-landing">
            <p className="jq-eyebrow">Hosted live play</p>
            <h1>Rocket League Jeopardy</h1>
            <p>Two boards, live buzzers, Daily Doubles, and Final Jeopardy. Play with a host who reads the clues and rules on your responses.</p>
            <div className="jq-actions">
              <Button kind="gold" disabled={!uid} onClick={() => { setScreen('create'); setError('') }}>Create room</Button>
              <Button disabled={!uid} onClick={() => { setScreen('join'); setError('') }}>Join room</Button>
            </div>
          </section>
        )}
        {!code && screen !== 'home' && (
          <section className="jq-entry">
            <p className="jq-eyebrow">Rocket League Jeopardy</p>
            <h1>{screen === 'create' ? 'Host a room' : 'Join a room'}</h1>
            <p>{screen === 'create' ? 'You’ll read clues, open buzzers, and judge answers. You won’t compete.' : 'Enter the code from your host. You’ll compete as a contestant.'}</p>
            <form className="jq-form" onSubmit={enter}>
              <label>Your name<input autoComplete="nickname" required maxLength={20} value={name} onChange={(event) => setName(event.target.value)} /></label>
              {screen === 'join' && <label>Room code<input required maxLength={8} placeholder="8-character code" autoCapitalize="characters" value={inputCode}
                onChange={(event) => setInputCode(event.target.value.toUpperCase())} /></label>}
              <button className="jq-button jq-button--gold" type="submit" disabled={!uid || busy}>{screen === 'create' ? 'Create Jeopardy room' : 'Join Jeopardy room'}</button>
            </form>
          </section>
        )}
        {code && !room && <Status>Opening your room…</Status>}
        {lobby && (
          <section className="jq-lobby">
            <header className="jq-lobby-code">
              <p className="jq-eyebrow">Room code</p>
              <h1>{code}</h1>
              <p><strong>{room.hostName}</strong> is the host.</p>
              <Button kind="plain" onClick={copyCode}>Copy code</Button>
              {copyMessage && <p role="status">{copyMessage}</p>}
            </header>
            <div className="jq-lobby-grid">
              <div className="jq-box">
                <h2>Contestants · {players.length}</h2>
                {players.length ? <ol className="jq-roster">{players.map(({ id, name: player }) => <li key={id}>{player}{id === uid && ' (you)'}</li>)}</ol>
                  : <p>Share the room code to invite contestants.</p>}
              </div>
              <div className="jq-box">
                <p className="jq-eyebrow">Question set</p>
                <h2>{isHost ? getJeopardySet(pickedSet).title : 'Hosted Jeopardy'}</h2>
                <p>Five categories per board, plus Final Jeopardy.</p>
                {isHost && JEOPARDY_SETS.length > 1 && <label className="jq-picker">
                  Choose a question set
                  <select value={pickedSet} onChange={(event) => setPickedSet(event.target.value)} disabled={busy}>
                    {JEOPARDY_SETS.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>}
                {isHost
                  ? <Button kind="gold" disabled={busy || !players.length} onClick={() => run(() => startJeopardy(code, room, pickedSet))}>Start game</Button>
                  : <Status>Waiting for the host to start.</Status>}
                {isHost && !players.length && <p className="jq-muted">At least one contestant needs to join.</p>}
              </div>
            </div>
          </section>
        )}
        {game?.phase === 'rules' && (
          <section className="jq-phase jq-rules">
            <p className="jq-eyebrow">Before we play</p>
            <h1>How to play</h1>
            <ol>
              <li>The host handles clue selection aloud and opens each tile on the board.</li>
              <li>When the buzzers open, you have 10 seconds to buzz. The clock stops on the first buzz, and that player answers aloud in the form of a question.</li>
              <li>A correct response earns the clue’s value. A miss subtracts the value, locks you out of that clue, and gives the remaining players a fresh 10 seconds. Passing on a regular clue costs nothing.</li>
              <li>Each board has one hidden Daily Double. The host assigns it to whoever picked the clue. Only that player can wager and answer. A wrong or missing response costs the wager.</li>
              <li>In Final Jeopardy, submit your wager and response privately with no timer. The host reveals responses one at a time, then judges them. Wagers stay private.</li>
            </ol>
            {isHost ? <Button kind="gold" disabled={busy || !keyData} onClick={() => dispatch('start-intro')}>Introduce categories</Button>
              : <Status>Waiting for the host.</Status>}
          </section>
        )}
        {intro && (
          <section className="jq-intro" key={game.roundId + '-' + game.introIndex}>
            <p className="jq-eyebrow">{round.title} · Category {game.introIndex + 1} of {round.categories.length}</p>
            <h1>{intro.title}</h1>
            {isHost ? (
              <>
                <aside className="jq-host-note">
                  <span className="jq-eyebrow">Host only · explain this category</span>
                  <p>{keyData?.CATEGORY_NOTES[intro.id] || 'Loading category notes…'}</p>
                </aside>
                <Button kind="gold" disabled={busy} onClick={() => dispatch('next-category')}>{game.introIndex + 1 === round.categories.length ? 'Show board' : 'Next category'}</Button>
              </>
            ) : <Status>Listen to the host explain the category.</Status>}
          </section>
        )}
        {(game?.phase === 'board' || regularClue) &&
          <Board {...{ game, players, isHost, busy, dispatch, overlay }} />}
        {overlay && (
          <ClueStage key={game.current.id} {...{ code, game, players, uid, isHost, busy, error, keyData, dispatch }}
            onDailyWager={(value) => run(() => wagerDailyDouble(code, game, value))}
            onBuzz={() => {
              const windowKey = game.runId + '-' + game.current.window
              if (actionBusy.current || buzzRequest.current === windowKey) return
              buzzRequest.current = windowKey
              run(() => buzzJeopardy(code, game)).then((ok) => {
                if (!ok && buzzRequest.current === windowKey) buzzRequest.current = null
              })
            }} />
        )}
        {game?.phase === 'round-complete' && (
          <section className="jq-phase jq-round-complete">
            <p className="jq-eyebrow">{round.title}</p>
            <h1>Board complete</h1>
            <p>Up next: {game.roundId === 'normal' ? 'Double Jeopardy' : 'Final Jeopardy'}.</p>
            {isHost ? <Button kind="gold" disabled={busy} onClick={() => dispatch('next-round')}>{game.roundId === 'normal' ? 'Go to next board' : 'Go to Final Jeopardy'}</Button>
              : <Status>Waiting for the host to continue.</Status>}
          </section>
        )}
        {(final || finalReview) && <Scores {...{ game, players, uid }} compact />}
        {final && <FinalStage key={game.runId} {...{ game, room, code, players, uid, isHost, busy, run, dispatch }} />}
        {finalReview && <FinalReview key={game.runId} {...{ game, room, code, players, isHost, keyData, busy, dispatch }} />}
        {['ties', 'results'].includes(game?.phase) && <Results {...{ game, players, isHost, uid, busy, dispatch }} onBack={handleBack} />}
        {game?.scores && !overlay && !final && !finalReview && game.phase !== 'results' && game.phase !== 'ties' && <Scores {...{ game, players, uid }} />}
        {error && !overlay && <p className="jq-error" role="alert">{error}</p>}
      </div>
    </main>
  )
}
