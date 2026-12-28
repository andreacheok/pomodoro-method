import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { previewOf, titleOf } from '../data/cards'
import type { Card } from '../data/cards'
import { glide } from '../helpers/glide'
import { useSmoothScroll } from '../hooks/useSmoothScroll'
import './Archive.css'

const DRAG_THRESHOLD = 6
/** How many cards peek out of the stack before you open it. */
const PEEK = 3

type ArchiveProps = {
  /** Already sorted and filtered. */
  cards: Card[]
  searching: boolean
  expanded: boolean
  onExpand: (expanded: boolean) => void
  /** Called with how far the cards were scrolled, in pixels. */
  onSpin: (distance: number) => void
  /** With a point, the card lands there. Without one it goes back where it was. */
  onRestore: (id: string, point?: { x: number; y: number }) => void
  onDelete: (id: string) => void
}

type Drag = { card: Card; x: number; y: number; width: number }

/** Minimized cards. A stack that spreads into a list when you scroll on it. */
export function Archive(props: ArchiveProps) {
  const { cards, searching, expanded, onExpand, onSpin, onRestore, onDelete } = props
  const list = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const open = expanded && cards.length > 0

  // Scrolling down spreads the cards out. Scrolling up past the top stacks them.
  useSmoothScroll(list, {
    shown: cards.length > 0,
    open,
    onOpenChange: onExpand,
    // With only a few cards there is nothing to scroll, but the tomato still spins.
    onPush: (distance) => onSpin(distance / 2),
  })

  useEffect(() => {
    if (!open) return
    const close = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && onExpand(false)
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open, onExpand])

  // Start the list from the top each time it is stacked again.
  useEffect(() => {
    if (!open) list.current?.scrollTo({ top: 0 })
  }, [open])

  const startDrag = (event: PointerEvent<HTMLElement>, card: Card) => {
    if (event.button !== 0 || event.pointerType === 'touch') return
    if ((event.target as HTMLElement).closest('button')) return
    event.preventDefault()
    const box = event.currentTarget.getBoundingClientRect()
    const grip = { x: event.clientX - box.left, y: event.clientY - box.top }
    const start = { x: event.clientX, y: event.clientY }
    let dragging = false

    const move = (e: globalThis.PointerEvent) => {
      if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return
      dragging = true
      setDrag({ card, x: e.clientX - grip.x, y: e.clientY - grip.y, width: box.width })
    }
    const stop = (e: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      if (!dragging) {
        if (!open && e.type === 'pointerup') onExpand(true)
        return
      }
      const area = document.querySelector('.workspace')!.getBoundingClientRect()
      const inside = e.type === 'pointerup' && e.clientX > area.left && e.clientY > area.top - 40
      glide(card.id, () => {
        setDrag(null)
        if (inside) {
          onRestore(card.id, { x: e.clientX - grip.x - area.left, y: e.clientY - grip.y - area.top })
        }
      })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  if (cards.length === 0) {
    return (
      <p className="archive__empty">
        {searching ? 'nothing with that title' : 'minimized cards rest here'}
      </p>
    )
  }

  return (
    <section className="archive" aria-label="Archived cards" data-open={open}>
      <button type="button" className="archive__more" onClick={() => onExpand(!open)}>
        {open ? 'stack them' : `show all ${cards.length}`}
      </button>
      <div className="archive__window">
        <div
          ref={list}
          className="archive__list"
          onScroll={({ currentTarget: box }) => {
            onSpin(box.scrollTop - Number(box.dataset.scrolled ?? 0))
            box.dataset.scrolled = String(box.scrollTop)
            // The top edge only blurs once there is something above it.
            box.parentElement!.style.setProperty('--above', String(Math.min(1, box.scrollTop / 40)))
          }}
        >
          <ul style={{ '--count': cards.length } as CSSProperties}>
            {cards.map((card, i) => {
              const hidden = !open && i >= PEEK
              const depth = Math.min(i, PEEK - 1)
              const lifted = drag?.card.id === card.id
              return (
                <li
                  key={card.id}
                  className="archived"
                  data-card={lifted ? undefined : card.id}
                  data-hidden={hidden}
                  data-lifted={lifted}
                  inert={hidden}
                  style={{ '--i': i, '--depth': depth, zIndex: i } as CSSProperties}
                  onPointerDown={(event) => startDrag(event, card)}
                  onClick={(event) => {
                    // Touch screens don't drag from here, so a tap opens the stack.
                    const touch = (event.nativeEvent as globalThis.PointerEvent).pointerType === 'touch'
                    if (touch && !open) onExpand(true)
                  }}
                >
                  <Face card={card} onRestore={() => onRestore(card.id)} onDelete={() => onDelete(card.id)} />
                </li>
              )
            })}
          </ul>
        </div>
        <Edge side="top" />
        <Edge side="bottom" />
      </div>
      {drag && (
        <div
          className="archived archived--held"
          data-card={drag.card.id}
          style={{ left: drag.x, top: drag.y, width: drag.width }}
        >
          <Face card={drag.card} />
        </div>
      )}
    </section>
  )
}

/** Three blurs on top of each other, so cards melt away towards the edge. */
function Edge({ side }: { side: 'top' | 'bottom' }) {
  return (
    <div className="edge" data-side={side} aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  )
}

type FaceProps = { card: Card; onRestore?: () => void; onDelete?: () => void }

function Face({ card, onRestore, onDelete }: FaceProps) {
  return (
    <>
      <header className="archived__bar">
        <span data-untitled={!card.title.trim()}>{titleOf(card)}</span>
        <button type="button" aria-label={`Put back ${titleOf(card)}`} onClick={onRestore}>
          <svg viewBox="0 0 24 24">
            <path d="M12 2v20M2 12h20" />
          </svg>
        </button>
        <button type="button" aria-label={`Delete ${titleOf(card)}`} onClick={onDelete}>
          <svg viewBox="0 0 24 24">
            <path d="M3 3l18 18M21 3L3 21" />
          </svg>
        </button>
      </header>
      <p className="archived__preview">{previewOf(card)}</p>
    </>
  )
}
