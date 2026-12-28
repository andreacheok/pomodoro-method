import { useEffect, useEffectEvent } from 'react'
import type { RefObject } from 'react'

/**
 * How quickly the list catches up with your fingers. 6 is measured from
 * doantranminhthanh.com: a quick start, then a long soft landing. Lower is
 * floatier, higher is snappier.
 */
const CATCH_UP = 6
/** This close to the top counts as being there, in pixels. */
const NEAR_TOP = 8

type SmoothScroll = {
  /** Whether there is a list on the page at all. */
  shown: boolean
  /** Whether it is spread out. While it isn't, scrolling down opens it. */
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the distance when everything fits and there is nothing to scroll. */
  onPush: (distance: number) => void
}

/** Lets a list glide to where you scroll it, instead of jumping there. */
export function useSmoothScroll(list: RefObject<HTMLElement | null>, options: SmoothScroll) {
  const { shown, open } = options
  const setOpen = useEffectEvent(options.onOpenChange)
  const push = useEffectEvent(options.onPush)

  useEffect(() => {
    const box = list.current
    if (!shown || !box) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let at = 0
    let target = 0
    let pastTop = false
    let frame = 0
    let lastFrame = 0

    const step = (now: number) => {
      const seconds = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
      lastFrame = now
      at += (target - at) * (calm ? 1 : 1 - Math.exp(-CATCH_UP * seconds))
      if (Math.abs(target - at) < 0.5) at = target
      box.scrollTop = at
      if (pastTop && at < NEAR_TOP) setOpen(false)
      frame = at === target ? 0 : requestAnimationFrame(step)
    }

    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return // Zooming the page.
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      const distance = event.deltaY * (lines ? 16 : 1)
      if (!open) {
        if (distance > 0) setOpen(true)
        return
      }
      event.preventDefault()
      if (!frame) at = target = box.scrollTop
      // Already on the way to the top and still scrolling up: bring the menu back.
      pastTop = distance < 0 && target < 1
      const furthest = Math.max(0, box.scrollHeight - box.clientHeight)
      target = Math.min(furthest, Math.max(0, target + distance))
      if (furthest <= 1) push(distance)
      if (!frame) {
        lastFrame = performance.now()
        frame = requestAnimationFrame(step)
      }
    }

    // React's own onWheel can't stop the normal, jumpy scroll. This can.
    box.addEventListener('wheel', wheel, { passive: false })
    return () => {
      box.removeEventListener('wheel', wheel)
      cancelAnimationFrame(frame)
    }
  }, [list, shown, open])
}
