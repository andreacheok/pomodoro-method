import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { DIAL_MAX, MINUTE, usePomodoro } from '../hooks/usePomodoro'
import tomatoPhoto from '../assets/tomato.webp'
import { DialScene, PHOTO_SCALE } from '../scene/DialScene'
import './TomatoTimer.css'

/** Moving further than this turns a press into a drag of the dial. */
const DRAG_THRESHOLD = 5

function clockText(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}

type Press = { id: number; x: number; remaining: number; dragging: boolean; wasRunning: boolean }

export function TomatoTimer() {
  const { mode, status, remaining, rang, toggle, skip, setRemaining } = usePomodoro()
  const stage = useRef<HTMLDivElement>(null)
  const object = useRef<HTMLDivElement>(null)
  const scene = useRef<DialScene | null>(null)
  const press = useRef<Press | null>(null)
  const [hovered, setHovered] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const host = stage.current!
    const canvas = document.createElement('canvas')
    let dial: DialScene
    try {
      dial = new DialScene(canvas)
    } catch {
      return // No WebGL here: the photo still shows and the timer still works.
    }
    object.current!.append(canvas)
    scene.current = dial

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const applyMotion = () => (dial.reducedMotion = motion.matches)
    applyMotion()
    motion.addEventListener('change', applyMotion)
    const observer = new ResizeObserver(() => dial.setSize(host.clientWidth))
    observer.observe(host)

    return () => {
      motion.removeEventListener('change', applyMotion)
      observer.disconnect()
      dial.dispose()
      canvas.remove()
      scene.current = null
    }
  }, [])

  useEffect(() => {
    scene.current?.setMinutes(remaining / MINUTE)
  }, [remaining])

  const time = clockText(remaining)
  useEffect(() => {
    document.title = `${time} · ${mode}`
  }, [time, mode])

  /** The tomato is a circle in the middle of the photo. */
  const onTomato = (event: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect()
    const x = event.clientX - box.left - box.width / 2
    const y = event.clientY - box.top - box.height / 2
    return Math.hypot(x, y) < box.width / PHOTO_SCALE / 2
  }

  const handleDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || status === 'done' || !onTomato(event)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    press.current = {
      id: event.pointerId,
      x: event.clientX,
      remaining,
      dragging: false,
      wasRunning: status === 'running',
    }
    setPressed(true)
  }

  const handleMove = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (!p) {
      setHovered(event.pointerType === 'mouse' && onTomato(event))
      return
    }
    if (p.id !== event.pointerId) return
    const moved = event.clientX - p.x
    if (!p.dragging) {
      if (Math.abs(moved) < DRAG_THRESHOLD) return
      p.dragging = true
      p.x = event.clientX
      setDragging(true)
      setPressed(false)
      scene.current?.setDragging(true)
      if (p.wasRunning) toggle() // hold the clock while the dial is in hand
      return
    }
    // The front of the dial stays under the finger: 6 degrees is one minute.
    const radius = stage.current!.clientWidth / PHOTO_SCALE / 2
    const minutes = moved / radius / (Math.PI / 30)
    setRemaining(p.remaining + minutes * MINUTE)
  }

  const handleUp = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (!p || p.id !== event.pointerId) return
    press.current = null
    setPressed(false)
    const cancelled = event.type === 'pointercancel'
    if (!p.dragging) {
      if (!cancelled) toggle()
      return
    }
    setDragging(false)
    scene.current?.setDragging(false)
    if (remaining <= 0) skip()
    else if (p.wasRunning) toggle()
  }

  const handleLeave = () => {
    if (press.current) return
    setHovered(false)
  }

  const handleKey = (event: KeyboardEvent) => {
    if (status === 'done') return
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]
    if (step) {
      event.preventDefault()
      const next = remaining + step * MINUTE
      if (next <= 0) skip()
      else setRemaining(next)
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      toggle()
    }
  }

  const running = status === 'running'
  return (
    <section
      className="tomato-timer"
      aria-label="Pomodoro timer"
      data-hovered={hovered || dragging}
      data-paused={status === 'paused' && !dragging}
      data-dragging={dragging}
      data-ringing={status === 'done' && rang}
    >
      <p className="tomato-timer__time" aria-hidden="true">
        {[...time].map((character, i) => (
          <span key={i} data-colon={character === ':'}>
            {character}
          </span>
        ))}
      </p>

      <div className="tomato-timer__controls">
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

      <div
        ref={stage}
        className="tomato-timer__stage"
        data-loaded={loaded}
        data-pressed={pressed}
        role="slider"
        tabIndex={0}
        aria-label={`Minutes left in this ${mode}. Space starts or pauses.`}
        aria-valuemin={0}
        aria-valuemax={DIAL_MAX / MINUTE}
        aria-valuenow={Math.ceil(remaining / MINUTE)}
        aria-valuetext={`${time}, ${status}`}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onPointerLeave={handleLeave}
        onKeyDown={handleKey}
      >
        <div ref={object} className="tomato-timer__object">
          <img src={tomatoPhoto} alt="" draggable={false} onLoad={() => setLoaded(true)} />
        </div>
      </div>
    </section>
  )
}
