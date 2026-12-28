type Box = { left: number; top: number; right: number; bottom: number }

const GAP = 24
const STEP = 16

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/**
 * Finds room for a new card: the first empty spot, reading left to right and
 * top to bottom. When the workspace is full it picks the least crowded spot,
 * and it avoids covering the timer most of all.
 */
export function findSpot(
  workspace: HTMLElement,
  timer: HTMLElement,
  size: { width: number; height: number },
) {
  const area = workspace.getBoundingClientRect()
  const inside = (element: Element, grow: number): Box => {
    const box = element.getBoundingClientRect()
    return {
      left: box.left - area.left - grow,
      top: box.top - area.top - grow,
      right: box.right - area.left + grow,
      bottom: box.bottom - area.top + grow,
    }
  }
  const cards = [...workspace.querySelectorAll('[data-card]')].map((card) => inside(card, GAP))
  const clock = inside(timer, GAP)

  let best = { x: 0, y: 0, cost: Infinity }
  for (let y = 0; y <= Math.max(0, area.height - size.height - GAP); y += STEP) {
    for (let x = 0; x <= Math.max(0, area.width - size.width); x += STEP) {
      const box = { left: x, top: y, right: x + size.width, bottom: y + size.height }
      const cost =
        cards.reduce((sum, card) => sum + overlap(box, card), 0) + overlap(box, clock) * 3
      if (cost === 0) return { x, y }
      if (cost < best.cost) best = { x, y, cost }
    }
  }
  return { x: best.x, y: best.y }
}
