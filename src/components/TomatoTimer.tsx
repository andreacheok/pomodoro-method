import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { DIAL_MAX, MINUTE, usePomodoro } from '../hooks/usePomodoro'
import { CANVAS_SCALE, TomatoScene } from '../scene/TomatoScene'
import type { Finish } from '../scene/TomatoScene'
import './TomatoTimer.css'

/** Moving further than this turns a press into a drag of the dial. */
const DRAG_THRESHOLD = 5

function clockText(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}

type Press = { id: number; x: number; remaining: number; dragging: boolean; wasRunning: boolean }

export function TomatoTimer({ finish = 'steel' }: { finish?: Finish }) {
  const { mode, status, remaining, rang, toggle, skip, setRemaining } = usePomodoro()
  const stage = useRef<HTMLDivElement>(null)
  const scene = useRef<TomatoScene | null>(null)
  const press = useRef<Press | null>(null)
  const [hovered, setHovered] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [no3d, setNo3d] = useState(false)

  useEffect(() => {
    const host = stage.current!
    const canvas = document.createElement('canvas')
    let tomato: TomatoScene
    try {
      tomato = new TomatoScene(canvas, finish)
    } catch {
      // No WebGL here: a plain circle stands in, and the timer still works.
      const id = setTimeout(() => setNo3d(true))
      return () => clearTimeout(id)
    }
    host.append(canvas)
    scene.current = tomato

    const watchCursor = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const box = host.getBoundingClientRect()
      const reach = (offset: number, span: number) => Math.max(-1, Math.min(1, offset / span))
      tomato.lookAt({
        x: reach(event.clientX - box.left - box.width / 2, box.width),
        y: reach(box.top + box.height / 2 - event.clientY, box.height),
      })
    }
    const forgetCursor = () => tomato.lookAt(null)
    window.addEventListener('pointermove', watchCursor)
    document.documentElement.addEventListener('pointerleave', forgetCursor)

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const applyMotion = () => (tomato.reducedMotion = motion.matches)
    applyMotion()
    motion.addEventListener('change', applyMotion)
    const observer = new ResizeObserver(() => tomato.setSize(host.clientWidth))
    observer.observe(host)
    tomato.arrive()

    return () => {
      motion.removeEventListener('change', applyMotion)
      observer.disconnect()
      window.removeEventListener('pointermove', watchCursor)
      document.documentElement.removeEventListener('pointerleave', forgetCursor)
      tomato.dispose()
      canvas.remove()
      scene.current = null
    }
  }, [finish])

  useEffect(() => {
    scene.current?.setMinutes(remaining / MINUTE)
  }, [remaining, finish])

  useEffect(() => {
    if (status === 'done' && rang) scene.current?.ring()
  }, [status, rang])

  // It ticks while running, rocks gently when waiting, and holds still if paused.
  useEffect(() => {
    scene.current?.setLife(
      dragging || status === 'paused' || status === 'done'
        ? 'still'
        : status === 'running'
          ? 'ticking'
          : 'resting',
    )
  }, [status, dragging, finish])

  const time = clockText(remaining)
  useEffect(() => {
    document.title = `${time} · ${mode}`
  }, [time, mode])

  /** Pointer position across the canvas, from -1 to 1, with y pointing up. */
  const locate = (event: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect()
    return {
      x: ((event.clientX - box.left) / box.width) * 2 - 1,
      y: 1 - ((event.clientY - box.top) / box.height) * 2,
    }
  }
  const onTomato = (event: PointerEvent) => {
    const { x, y } = locate(event)
    return scene.current ? scene.current.hits(x, y) : Math.hypot(x, y) < 1 / CANVAS_SCALE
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
    scene.current?.press()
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
      scene.current?.release()
      scene.current?.setDragging(true)
      if (p.wasRunning) toggle() // hold the clock while the dial is in hand
      return
    }
    // The front of the dial stays under the finger: 6 degrees is one minute.
    const radius = stage.current!.clientWidth / CANVAS_SCALE / 2
    const minutes = moved / radius / (Math.PI / 30)
    setRemaining(p.remaining + minutes * MINUTE)
  }

  const handleUp = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (!p || p.id !== event.pointerId) return
    press.current = null
    const cancelled = event.type === 'pointercancel'
    if (!p.dragging) {
      scene.current?.release()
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
        data-no3d={no3d}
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
      />
    </section>
  )
}
