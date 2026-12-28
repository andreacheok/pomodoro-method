import { useEffect } from 'react'
import { usePomodoro } from '../hooks/usePomodoro'
// import { Tomato } from './Tomato' // BIG TOMATO, 1 of 2: remove the first // to bring it back
import './Timer.css'

function clockText(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}

type TimerProps = {
  /** The name of the task being worked on, if one is picked. */
  task?: string
  /** Called when a focus round runs all the way out. Skipping doesn't count. */
  onPomodoro: () => void
}

export function Timer({ task, onPomodoro }: TimerProps) {
  const pomodoro = usePomodoro()
  const { mode, status, remaining, rang, toggle, skip } = pomodoro
  const running = status === 'running'
  const ringing = status === 'done' && rang

  const label = mode === 'break' ? 'break' : task
  const time = clockText(remaining)
  useEffect(() => {
    document.title = `${time} · ${mode}`
  }, [time, mode])

  useEffect(() => {
    if (ringing && mode === 'focus') onPomodoro()
  }, [ringing, mode, onPomodoro])

  return (
    <section
      className="timer"
      aria-label="Pomodoro timer"
      data-paused={status === 'paused'}
      data-zero={status === 'done'}
    >
      {label && (
        <p key={label} className="timer__label">
          {label}
        </p>
      )}
      <p className="timer__time" role="timer" aria-label={`${time}, ${mode}`}>
        {[...time].map((character, i) => (
          <span key={i} aria-hidden="true" data-colon={character === ':'}>
            {character}
          </span>
        ))}
      </p>

      <div className="timer__controls">
        <button type="button" onClick={toggle} aria-label={running ? 'Pause' : 'Start'}>
          <svg viewBox="0 0 48 48" aria-hidden="true">
            {running ? <path d="M9 2h7v44H9zM32 2h7v44h-7z" /> : <path d="M6 2l39 22L6 46z" />}
          </svg>
        </button>
        <button
          type="button"
          onClick={skip}
          aria-label={mode === 'focus' ? 'Skip to break' : 'Skip to focus'}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <path d="M0 2l38 22L0 46zM42 2h6v44h-6z" />
          </svg>
        </button>
      </div>

      {/* BIG TOMATO, 2 of 2: delete this line and the closing one below to bring it back
      <Tomato pomodoro={pomodoro} />
      */}
    </section>
  )
}
