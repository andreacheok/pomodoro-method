import { useState } from 'react'
import type { CSSProperties, Dispatch, PointerEvent } from 'react'
import { PLACEHOLDERS, SIZES, SMALLEST, titleOf } from '../data/cards'
import type { Card as CardData } from '../data/cards'
import type { Board, BoardAction } from '../hooks/useBoard'
import { CalendarCard } from './CalendarCard'
import { ListCard } from './ListCard'
import { MatrixCard } from './MatrixCard'
import './Card.css'

const DRAG_THRESHOLD = 5
/** Below this width cards sit in one column and can't be dragged around. */
const COLUMN = '(max-width: 639px)'
const CORNERS = ['top left', 'top right', 'bottom left', 'bottom right']

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Calls `onMove` as the pointer moves, until it is let go. */
function followPointer(onMove: (event: globalThis.PointerEvent) => void, onStop: () => void) {
  const stop = () => {
    onStop()
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', stop)
  window.addEventListener('pointercancel', stop)
}

/** Letting go of a drag also counts as a click. This stops it from pressing anything. */
function skipNextClick() {
  const skip = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', skip, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', skip, { capture: true }))
}

/** The edges of the whole page, measured from the workspace the card sits in. */
function pageAround(card: HTMLElement) {
  const space = card.offsetParent as HTMLElement
  const page = space.offsetParent as HTMLElement
  return {
    left: -space.offsetLeft,
    top: -space.offsetTop,
    right: page.clientWidth - space.offsetLeft,
    bottom: page.clientHeight - space.offsetTop,
  }
}

type CardProps = {
  card: CardData
  board: Board
  dispatch: Dispatch<BoardAction>
  /** Just added, so it drops in and its title is ready to type in. */
  fresh: boolean
  onMinimize: () => void
  onDelete: () => void
}

/** The frame every card shares: title, minimize, delete, dragging and resizing. */
export function Card({ card, board, dispatch, fresh, onMinimize, onDelete }: CardProps) {
  const [held, setHeld] = useState(false)
  const [sizing, setSizing] = useState(false)
  const { width, height } = { ...SIZES[card.kind], ...card }

  /** Drags from anywhere on the card, except where a drag already means something. */
  const startDrag = (event: PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if (event.button !== 0 || window.matchMedia(COLUMN).matches) return
    if (target.closest('.row__grip, .card__corner')) return
    if (!target.closest('.card__bar')) {
      // Fingers scroll the card, so they drag it by the title bar only.
      if (event.pointerType === 'touch') return
      // In a field you are typing in, dragging selects the text.
      if (target === document.activeElement && target.matches('input, textarea')) return
      const onScrollbar = event.nativeEvent.offsetX > target.clientWidth
      if (target.matches('.rows, textarea') && onScrollbar) return
    }
    const box = event.currentTarget
    const page = pageAround(box)
    const from = { x: event.clientX - box.offsetLeft, y: event.clientY - box.offsetTop }
    const start = { x: event.clientX, y: event.clientY }
    let dragging = false

    const move = (e: globalThis.PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return
        dragging = true
        setHeld(true)
        ;(document.activeElement as HTMLElement | null)?.blur()
      }
      window.getSelection()?.removeAllRanges()
      const x = clamp(e.clientX - from.x, page.left, page.right - box.offsetWidth)
      const y = clamp(e.clientY - from.y, page.top, page.bottom - 60)
      dispatch({ type: 'place', card: card.id, x, y })
    }
    followPointer(move, () => {
      setHeld(false)
      if (dragging) skipNextClick()
    })
  }

  /** The dragged corner follows the pointer, and the opposite one stays put. */
  const startResize = (event: PointerEvent<HTMLElement>, corner: string) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const box = event.currentTarget.closest('article')!
    const page = pageAround(box)
    const left = box.offsetLeft
    const top = box.offsetTop
    const right = left + box.offsetWidth
    const bottom = top + box.offsetHeight
    const start = { x: event.clientX, y: event.clientY }
    const least = SMALLEST[card.kind]
    setSizing(true)

    const move = (e: globalThis.PointerEvent) => {
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      const next = { x: left, y: top, width: right - left, height: bottom - top }
      if (corner.includes('left')) {
        next.x = clamp(left + dx, page.left, right - least.width)
        next.width = right - next.x
      } else {
        next.width = clamp(right + dx, left + least.width, page.right) - left
      }
      if (corner.includes('top')) {
        next.y = clamp(top + dy, page.top, bottom - least.height)
        next.height = bottom - next.y
      } else {
        const lowest = Math.max(bottom, page.bottom)
        next.height = clamp(bottom + dy, top + least.height, lowest) - top
      }
      dispatch({ type: 'resize', card: card.id, ...next })
    }
    followPointer(move, () => setSizing(false))
  }

  const style = {
    '--x': `${card.x}px`,
    '--y': `${card.y}px`,
    '--width': `${width}px`,
    '--height': `${height}px`,
    zIndex: card.z,
  } as CSSProperties

  return (
    <article
      className="card"
      data-card={card.id}
      data-kind={card.kind}
      data-fresh={fresh}
      data-held={held}
      data-sizing={sizing}
      style={style}
      aria-label={titleOf(card)}
      onPointerDown={(e) => {
        dispatch({ type: 'raise', card: card.id })
        startDrag(e)
      }}
    >
      <header className="card__bar">
        <input
          className="card__title"
          aria-label="Title"
          value={card.title}
          placeholder={PLACEHOLDERS[card.kind]}
          autoFocus={fresh && !window.matchMedia(COLUMN).matches}
          onChange={(e) => dispatch({ type: 'rename', card: card.id, title: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <button type="button" aria-label="Move to archive" onClick={onMinimize}>
          <svg viewBox="0 0 24 24">
            <path d="M1 12h22" />
          </svg>
        </button>
        <button type="button" aria-label="Delete" onClick={onDelete}>
          <svg viewBox="0 0 24 24">
            <path d="M3 3l18 18M21 3L3 21" />
          </svg>
        </button>
      </header>

      {card.kind === 'list' && (
        <ListCard card={card} activeTask={board.activeTask} dispatch={dispatch} />
      )}
      {card.kind === 'matrix' && <MatrixCard card={card} dispatch={dispatch} />}
      {(card.kind === 'monthly' || card.kind === 'weekly') && (
        <CalendarCard kind={card.kind} notes={board.notes} dispatch={dispatch} />
      )}
      {card.kind === 'sticky' && (
        <textarea
          className="card__note"
          aria-label="Note"
          placeholder="write anything"
          value={card.text}
          onChange={(e) => dispatch({ type: 'write', card: card.id, text: e.target.value })}
        />
      )}

      {CORNERS.map((corner) => (
        <span
          key={corner}
          className="card__corner"
          data-corner={corner}
          onPointerDown={(e) => startResize(e, corner)}
        />
      ))}
    </article>
  )
}
