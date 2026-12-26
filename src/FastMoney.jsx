import { useEffect, useRef, useState } from 'react'
import { FAST_MONEY_QUESTION_COUNT, fastMoneyTotals } from './fastMoneyEngine.js'
import './fastMoney.css'

const QUESTIONS = Array.from({ length: FAST_MONEY_QUESTION_COUNT }, (_, index) => index + 1)

function useRemainingSeconds(deadline, now) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((deadline - now()) / 1000)))
  useEffect(() => {
    const sync = () => setSeconds(Math.max(0, Math.ceil((deadline - now()) / 1000)))
    sync()
    const timer = setInterval(sync, 100)
    return () => clearInterval(timer)
  }, [deadline, now])
  return seconds
}

function FirstAnswer({ firstName, answer, loading, unavailable }) {
  return (
    <p className="jq-fm-reminder">
      {firstName}’s Round 1 answer: <strong>{unavailable ? 'Unavailable' : loading ? 'Loading…' : answer || 'No answer'}</strong>
    </p>
  )
}

function TimedCards({ fast, questions, firstName, firstAnswers, firstAnswersUnavailable, now, busy, dispatch, Button, Status }) {
  const [card, setCard] = useState(1)
  const expireTry = useRef(0)
  const seconds = useRemainingSeconds(fast.deadline, now)

  useEffect(() => {
    if (seconds > 0 || now() < fast.deadline) return undefined
    const expire = () => {
      if (!busy && Date.now() - expireTry.current > 1500) {
        expireTry.current = Date.now()
        dispatch('fm-expire', { attempt: fast.attempt }, true)
      }
    }
    expire()
    const timer = setInterval(expire, 1600)
    return () => clearInterval(timer)
  }, [seconds, now, fast.deadline, fast.attempt, busy, dispatch])

  return (
    <>
      <div className={'jq-fm-timer' + (seconds <= 5 ? ' jq-fm-timer--low' : '')}
        role="timer" aria-label={seconds + ' seconds left'}>{seconds}s</div>
      {seconds > 0 ? (
        <>
          <div className="jq-fm-card" key={card}>
            <p className="jq-eyebrow">Question {card} of {FAST_MONEY_QUESTION_COUNT}</p>
            <h2>{questions[card - 1]}</h2>
            {fast.round === 1 && (
              <FirstAnswer firstName={firstName} answer={firstAnswers?.[card]?.answer}
                loading={!firstAnswers} unavailable={firstAnswersUnavailable} />
            )}
          </div>
          <div className="jq-actions jq-fm-card-picker" aria-label="Question cards">
            {QUESTIONS.map((number) => (
              <Button key={number} kind={card === number ? 'gold' : 'plain'} aria-pressed={card === number}
                aria-label={'Question ' + number} onClick={() => setCard(number)}>{number}</Button>
            ))}
          </div>
          <div className="jq-actions">
            <Button kind="plain" disabled={card === 1} onClick={() => setCard(card - 1)}>Previous card</Button>
            <Button disabled={card === FAST_MONEY_QUESTION_COUNT} onClick={() => setCard(card + 1)}>Next card</Button>
          </div>
        </>
      ) : <Status>Time is up.</Status>}
      <div className="jq-actions">
        <Button kind="gold" disabled={busy} onClick={() => dispatch('fm-finish', { attempt: fast.attempt })}>Finish early</Button>
        <Button disabled={busy} onClick={() => dispatch('fm-add-time', { attempt: fast.attempt })}>+10 Seconds</Button>
        <Button kind="plain" disabled={busy} onClick={() => dispatch('fm-retry')}>Retry run</Button>
      </div>
    </>
  )
}

function ScoreSheet({ fast, questions, firstName, firstAnswers, firstAnswersUnavailable, busy, dispatch, Button }) {
  const [rows, setRows] = useState({})
  const setField = (number, field, value) => setRows((old) => ({
    ...old, [number]: { ...old[number], [field]: value },
  }))
  return (
    <form className="jq-form jq-fm-entry" onSubmit={(event) => {
      event.preventDefault()
      dispatch('fm-save', { attempt: fast.attempt, round: fast.round, rows })
    }}>
      <p>Enter the answers and points. Leave a skipped answer blank for 0. Enter 0 for a repeated or off-board answer. The waiting finalist can undeafen once you save.</p>
      {QUESTIONS.map((number, index) => (
        <fieldset className="jq-fm-entry-row" key={number}>
          <legend>{number}. {questions[index]}</legend>
          {fast.round === 1 && (
            <FirstAnswer firstName={firstName} answer={firstAnswers?.[number]?.answer}
              loading={!firstAnswers} unavailable={firstAnswersUnavailable} />
          )}
          <label>Answer {number}
            <input value={rows[number]?.answer ?? ''} maxLength={100}
              onChange={(event) => setField(number, 'answer', event.target.value)} />
          </label>
          <label>Points {number}
            <input inputMode="numeric" pattern="[0-9]{1,3}" maxLength={3} placeholder="0"
              value={rows[number]?.points ?? ''} onChange={(event) => setField(number, 'points', event.target.value)} />
          </label>
        </fieldset>
      ))}
      <div className="jq-actions">
        <button className="jq-button jq-button--gold" type="submit" disabled={busy}>
          Save scores
        </button>
        <Button kind="plain" disabled={busy} onClick={() => dispatch('fm-retry')}>Retry run</Button>
      </div>
    </form>
  )
}

function RevealBoard({ fast, names, championId, isHost, deck, deckError, busy, dispatch, onExit, Button, Status }) {
  const totals = fastMoneyTotals(fast)
  const complete = fast.step === 'winner'
  const tie = complete && totals[0] === totals[1]
  const championIndex = fast.finalistIds.indexOf(championId)
  const winner = championIndex >= 0 ? championIndex : totals[1] > totals[0] ? 1 : 0
  const nextShowsPoints = fast.revealAt % 2 === 1
  const activeQuestion = Math.min(Math.floor(fast.revealAt / 4) + 1, FAST_MONEY_QUESTION_COUNT)
  return (
    <section className="jq-fm-reveal" aria-label="Fast Money results">
      <header>
        <p className="jq-eyebrow">Fast Money</p>
        <h1 aria-live="polite">{complete ? names[winner] + ' wins the game!' : 'The reveal'}</h1>
        {tie && <p>Fast Money tied. {names[winner]} takes the win for finishing first in Jeopardy.</p>}
      </header>
      <div className="jq-fm-board">
        {names.map((name, round) => (
          <div className="jq-fm-column" key={round}>
            <h2>{name}</h2>
            <ol>
              {QUESTIONS.map((number) => {
                const shown = fast.shown?.[round]?.[number]
                return (
                  <li className="jq-fm-row" key={number} aria-label={'Question ' + number}>
                    <span className="jq-fm-answer">{shown && <strong className="jq-fm-flip">{shown.answer}</strong>}</span>
                    <span className="jq-fm-points">{shown?.points != null && <strong className="jq-fm-flip">{shown.points}</strong>}</span>
                  </li>
                )
              })}
            </ol>
            <div className={'jq-fm-total' + (complete && winner === round ? ' jq-fm-total--winner' : '')}>
              <span>Total</span><strong aria-live="polite">{totals[round]}</strong>
            </div>
          </div>
        ))}
      </div>
      {isHost && !complete && (
        <Button kind="gold" disabled={busy} onClick={() => dispatch('fm-reveal')}>
          {nextShowsPoints ? 'Next · reveal points' : 'Next · reveal answer'}
        </Button>
      )}
      {!isHost && !complete && <Status>Watch the host reveal the answers.</Status>}
      {complete && <Button kind="gold" onClick={onExit}>Back to Main Menu</Button>}
      {isHost && (
        <aside className="jq-fm-top-key" aria-label="Host only: number one answers">
          <h2>Host only · #1 survey answers</h2>
          {deck ? (
            <ol>
              {deck.topAnswers.map(({ answer, points }, index) => (
                <li key={index} title={deck.questions[index]}
                  aria-current={!complete && index + 1 === activeQuestion ? 'step' : undefined}>
                  <span className="jq-eyebrow">Q{index + 1} · {points} pts</span>
                  <strong>{answer}</strong>
                </li>
              ))}
            </ol>
          ) : <Status>{deckError || 'Loading the survey answers…'}</Status>}
        </aside>
      )}
    </section>
  )
}

export default function FastMoney({
  setId, fast, players, uid, isHost, busy, dispatch, championId, loadFirstAnswers, now, onExit, Button, Status,
}) {
  const [deck, setDeck] = useState(null)
  const questions = deck?.questions
  const [firstAnswersResult, setFirstAnswersResult] = useState(null)
  const [firstAnswersRetry, setFirstAnswersRetry] = useState(0)
  const [deckError, setDeckError] = useState('')
  const { step, round, firstSheet } = fast
  const finalist = fast.finalistIds.indexOf(uid)
  const names = fast.finalistIds.map((id) => players.find((player) => player.id === id)?.name || 'Contestant')
  const firstName = names[0]
  const currentName = names[round]
  const timed = step === 'running'
  const revealReady = step === 'reveal-ready'
  const reveal = step === 'reveal' || step === 'winner'
  const answersResult = firstAnswersResult?.key === firstSheet ? firstAnswersResult : null
  const firstAnswers = answersResult?.rows
  const firstAnswersUnavailable = round === 1 && (!firstSheet || Boolean(answersResult?.error))

  useEffect(() => {
    if (!isHost) return undefined
    let active = true
    import('./fastMoneyPrompts.js').then(({ FAST_MONEY_DECKS }) => {
      const selected = FAST_MONEY_DECKS[setId]
      if (!selected || selected.questions.length !== FAST_MONEY_QUESTION_COUNT ||
        selected.topAnswers.length !== FAST_MONEY_QUESTION_COUNT) {
        throw new Error('Missing Fast Money deck')
      }
      if (active) setDeck(selected)
    })
      .catch(() => { if (active) setDeckError('The question deck couldn’t load. Refresh to try again.') })
    return () => { active = false }
  }, [isHost, setId])

  useEffect(() => {
    if (!isHost || !firstSheet || reveal) return undefined
    let active = true
    loadFirstAnswers(firstSheet).then((rows) => { if (active) setFirstAnswersResult({ key: firstSheet, rows }) })
      .catch(() => {
        if (active) setFirstAnswersResult({ key: firstSheet, error: 'Round 1 answers couldn’t load.' })
      })
    return () => { active = false }
  }, [firstSheet, isHost, loadFirstAnswers, reveal, firstAnswersRetry])

  const retryFirstAnswers = () => {
    setFirstAnswersResult(null)
    setFirstAnswersRetry((count) => count + 1)
  }

  if (reveal) return <RevealBoard {...{ fast, names, championId, isHost, deck, deckError, busy, dispatch, onExit, Button, Status }} />
  if (!isHost && finalist < 0) return null

  if (step === 'rules') {
    return (
      <section className="jq-phase jq-fm-phase">
        <p className="jq-eyebrow">Championship round</p>
        <h1>Fast Money</h1>
        <p><strong>{names[0]}</strong> goes first, then <strong>{names[1]}</strong>.</p>
        <ol className="jq-fm-rules">
          <li>Answer five questions out loud in 30 seconds. Say “pass” to skip and come back later.</li>
          <li>Deafen while the other contestant plays and wait for the on-screen cue to undeafen. The second contestant can’t repeat the first contestant’s answer to the same question.</li>
          <li>The higher Fast Money total wins the game. If the totals tie, the Jeopardy leader wins.</li>
        </ol>
        {isHost ? <Button kind="gold" disabled={busy} onClick={() => dispatch('fm-next')}>Next</Button>
          : <Status>Waiting for the host.</Status>}
      </section>
    )
  }

  if (!isHost) {
    const canUndeafen = (step === 'ready' && round === 1 && finalist === round) ||
      (revealReady && finalist !== round)
    const waiting = ['ready', 'running', 'buffer', 'entry'].includes(step) && finalist !== round
    return (
      <section className="jq-phase jq-fm-phase">
        {revealReady ? <h1>Get ready for the reveal</h1>
          : timed ? <h1>{finalist === round ? 'Listen to the host' : 'Wait your turn'}</h1>
          : step === 'ready' ? <h1>{finalist === round ? 'Get ready' : 'Wait your turn'}</h1>
            : <h1>Taking a breather</h1>}
        {waiting && <Status>{step === 'ready' ? 'Deafen before the run starts.' : 'Stay deafened until the board tells you to undeafen.'}</Status>}
        {canUndeafen && (
          <p className="jq-fm-voice-cue" role="status"><strong>You can undeafen now.</strong></p>
        )}
        {(['buffer', 'entry'].includes(step) || revealReady) && finalist === round && <Status>Waiting for the host to continue.</Status>}
      </section>
    )
  }

  return (
    <section className="jq-phase jq-fm-phase">
      <p className="jq-eyebrow">Fast Money · Round {round + 1} of 2</p>
      <h1>{revealReady ? 'Ready to reveal' : currentName}</h1>
      {step === 'ready' && (
        <>
          <Status>{round === 1 ? currentName + ' can undeafen now. ' : ''}{names[1 - round]} should deafen. Confirm {currentName} can hear you before starting.</Status>
          {round === 1 && !firstAnswers && !firstAnswersUnavailable && <Status>Loading {firstName}’s Round 1 answers…</Status>}
          <div className="jq-fm-timer" aria-label="30 seconds">30s</div>
          <Button kind="gold" disabled={busy || !questions || (round === 1 && !firstAnswers && !firstAnswersUnavailable)}
            onClick={() => dispatch('fm-start')}>Start 30 seconds</Button>
        </>
      )}
      {timed && questions && <TimedCards key={fast.attempt} {...{ fast, questions, firstName, firstAnswers, firstAnswersUnavailable, now, busy, dispatch, Button, Status }} />}
      {step === 'buffer' && (
        <>
          <h2>Scoring break</h2>
          <p>Send {currentName}’s five answers to ChatGPT in question order. {deck && <>Ask it to score them using <strong>{deck.surveyId}</strong>. </>}When you have the points, open the score sheet.</p>
          <div className="jq-actions">
            <Button kind="gold" disabled={busy || !questions} onClick={() => dispatch('fm-entry')}>Enter answers &amp; points</Button>
            <Button kind="plain" disabled={busy} onClick={() => dispatch('fm-retry')}>Retry run</Button>
          </div>
        </>
      )}
      {step === 'entry' && questions && <ScoreSheet key={fast.attempt} {...{ fast, questions, firstName, firstAnswers, firstAnswersUnavailable, busy, dispatch, Button }} />}
      {revealReady && (
        <>
          <Status>{firstName} can undeafen now. Open the reveal board when everyone is ready.</Status>
          <Button kind="gold" disabled={busy} onClick={() => dispatch('fm-start-reveal')}>Show reveal board</Button>
        </>
      )}
      {answersResult?.error && (
        <div className="jq-actions">
          <p className="jq-error" role="alert">{answersResult.error}</p>
          <Button kind="plain" onClick={retryFirstAnswers}>Reload Round 1 answers</Button>
        </div>
      )}
      {!questions && !deckError && <Status>Loading question deck…</Status>}
      {deckError && <p className="jq-error" role="alert">{deckError}</p>}
    </section>
  )
}
