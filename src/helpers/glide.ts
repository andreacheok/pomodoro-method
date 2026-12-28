import { flushSync } from 'react-dom'

/**
 * Makes a card fly between the workspace and the archive, instead of vanishing
 * from one and popping up in the other. The browser does the in-between frames.
 * Older browsers, and people who prefer less motion, just see it move at once.
 */
export function glide(card: string, update: () => void) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (calm || !document.startViewTransition) {
    update()
    return
  }
  const find = () => document.querySelector<HTMLElement>(`[data-card="${card}"]`)
  const mark = (name: string) => {
    const element = find()
    if (element) element.style.viewTransitionName = name
  }

  mark('moving-card')
  const flight = document.startViewTransition(() => {
    mark('')
    flushSync(update)
    mark('moving-card')
  })
  flight.ready.catch(() => {}) // Skipped, for example because the tab is hidden.
  flight.finished.finally(() => mark(''))
}
