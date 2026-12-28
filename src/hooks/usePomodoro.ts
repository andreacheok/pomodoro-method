import { useCallback, useEffect, useReducer } from 'react'

export const MINUTE = 60_000
export const DIAL_MAX = 60 * MINUTE
export const LENGTHS = { focus: 25 * MINUTE, break: 5 * MINUTE }

export type Mode = keyof typeof LENGTHS
/** `done` is the short moment at zero before the dial winds to the next round. */
export type Status = 'ready' | 'running' | 'paused' | 'done'

type State = {
  mode: Mode
  status: Status
  remaining: number
  /** Clock time when a running round ends. Keeps it honest in background tabs. */
  endsAt: number
  /** The round ran out by itself, so it should ring. */
  rang: boolean
}

type Action =
  | { type: 'toggle'; now: number }
  | { type: 'tick'; now: number }
  | { type: 'set'; remaining: number; now: number }
  | { type: 'skip' }
  | { type: 'next' }

const fresh = (mode: Mode): State => ({
  mode,
  status: 'ready',
  remaining: LENGTHS[mode],
  endsAt: 0,
  rang: false,
})

function reducer(state: State, action: Action): State {
  if (state.status === 'done') {
    return action.type === 'next' ? fresh(state.mode === 'focus' ? 'break' : 'focus') : state
  }
  switch (action.type) {
    case 'toggle':
      return state.status === 'running'
        ? { ...state, status: 'paused', remaining: Math.max(0, state.endsAt - action.now) }
        : { ...state, status: 'running', endsAt: action.now + state.remaining }
    case 'tick': {
      if (state.status !== 'running') return state
      const remaining = state.endsAt - action.now
      return remaining > 0
        ? { ...state, remaining }
        : { ...state, remaining: 0, status: 'done', rang: true }
    }
    case 'set': {
      const remaining = Math.min(DIAL_MAX, Math.max(0, action.remaining))
      return { ...state, remaining, endsAt: action.now + remaining }
    }
    case 'skip':
      return { ...state, remaining: 0, status: 'done', rang: false }
    case 'next':
      return state
  }
}

export function usePomodoro() {
  const [state, dispatch] = useReducer(reducer, 'focus', fresh)
  const { status, rang } = state

  useEffect(() => {
    if (status !== 'running') return
    const tick = () => dispatch({ type: 'tick', now: Date.now() })
    const id = setInterval(tick, 200)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [status])

  // Stay on zero for a moment before moving to the next round.
  useEffect(() => {
    if (status !== 'done') return
    const id = setTimeout(() => dispatch({ type: 'next' }), rang ? 2400 : 800)
    return () => clearTimeout(id)
  }, [status, rang])

  const toggle = useCallback(() => dispatch({ type: 'toggle', now: Date.now() }), [])
  const skip = useCallback(() => dispatch({ type: 'skip' }), [])
  const setRemaining = useCallback(
    (remaining: number) => dispatch({ type: 'set', remaining, now: Date.now() }),
    [],
  )

  return { ...state, toggle, skip, setRemaining }
}

export type Pomodoro = ReturnType<typeof usePomodoro>
