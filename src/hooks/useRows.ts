import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'

type Move = (task: string, lane: number, index: number) => void

/** Where an element sits inside the card, ignoring any animation it is in. */
function placeIn(root: HTMLElement, element: HTMLElement) {
  let x = 0
  let y = 0
  for (
    let at: HTMLElement | null = element;
    at && at !== root;
    at = at.offsetParent as HTMLElement | null
  ) {
    x += at.offsetLeft
    y += at.offsetTop
  }
  return { x, y }
}

/**
 * Lets task rows be dragged into a new order, or into another box of a matrix.
 * Rows that change place for any reason slide there. Rows need `data-row`, and
 * the boxes that hold them need `data-lane`.
 */
export function useRows(root: RefObject<HTMLElement | null>, onMove: Move) {
  const places = useRef(new Map<string, { x: number; y: number }>())
  const size = useRef('')
  const [lifted, setLifted] = useState<string | null>(null)

  // After every change, slide each row from where it was to where it is now.
  useLayoutEffect(() => {
    const card = root.current
    if (!card) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // While a card is being resized its rows should stick to it, not slide after it.
    const resized = size.current !== `${card.offsetWidth} ${card.offsetHeight}`
    size.current = `${card.offsetWidth} ${card.offsetHeight}`
    const next = new Map<string, { x: number; y: number }>()
    card.querySelectorAll<HTMLElement>('[data-row]').forEach((row) => {
      const id = row.dataset.row!
      const place = placeIn(card, row)
      const old = places.current.get(id)
      next.set(id, place)
      if (calm || resized || !old || (old.x === place.x && old.y === place.y)) return
      row.animate(
        [{ translate: `${old.x - place.x}px ${old.y - place.y}px` }, { translate: '0 0' }],
        { duration: 380, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' },
      )
    })
    places.current = next
  })

  const startDrag = useCallback(
    (event: PointerEvent, task: string) => {
      if (event.button !== 0) return
      event.preventDefault()
      setLifted(task)
      let last = ''

      const move = ({ clientX, clientY }: globalThis.PointerEvent) => {
        const lane = document
          .elementsFromPoint(clientX, clientY)
          .map((element) => element.closest<HTMLElement>('[data-lane]'))
          .find((element) => element && root.current?.contains(element))
        if (!lane) return
        const top = lane.getBoundingClientRect().top - lane.scrollTop
        const rows = [...lane.querySelectorAll<HTMLElement>('[data-row]')]
        const index = rows.filter(
          (row) =>
            row.dataset.row !== task && top + row.offsetTop + row.offsetHeight / 2 < clientY,
        ).length
        const spot = `${lane.dataset.lane} ${index}`
        if (spot === last) return
        last = spot
        onMove(task, Number(lane.dataset.lane), index)
      }
      const stop = () => {
        setLifted(null)
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', stop)
        window.removeEventListener('pointercancel', stop)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', stop)
      window.addEventListener('pointercancel', stop)
    },
    [root, onMove],
  )

  return { lifted, startDrag }
}
