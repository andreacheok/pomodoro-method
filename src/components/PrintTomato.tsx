import './PrintTomato.css'

/** Unripe, turning and ripe. */
const GREEN = '#8fae5d'
const YELLOW = '#f2b632'
const RED = '#ff340c'

/** 0 is green, halfway is yellow, 1 is red. */
function ripenessColor(ripeness: number) {
  const r = Math.min(1, Math.max(0, ripeness))
  return r < 0.5
    ? `color-mix(in oklab, ${YELLOW} ${r * 200}%, ${GREEN})`
    : `color-mix(in oklab, ${RED} ${(r - 0.5) * 200}%, ${YELLOW})`
}

/**
 * A flat tomato that looks cut from paper: wobbly edges, solid colour and a
 * star of leaves. Used for the menu and for every task.
 */
export function PrintTomato({ ripeness = 1 }: { ripeness?: number }) {
  return (
    <svg className="print-tomato" viewBox="0 0 64 60" aria-hidden="true">
      <path
        className="print-tomato__fruit"
        style={{ fill: ripenessColor(ripeness) }}
        d="M31 3.5C38 2 47 4.5 53 10c6 5.6 8.6 13.5 8 21-.7 8.5-4.5 15.5-11 20.3C44 55.7 37 57.6 30 57c-8-.6-15.5-3.8-20.6-9.6C4.5 41.8 2.3 35 3 27.6 3.7 20 7.3 13.5 13 9c5.3-4 11.5-4.3 18-5.5z"
      />
      <path
        className="print-tomato__leaves"
        d="M30.2 23.6C28.3 15.3 28.9 8.2 33.4 1.8c2.6 6.4 3.2 12.8 2.3 19.6 6.4-4.6 13.4-6.8 21.4-6.1-4.6 6.4-10.6 10.8-18.2 12.8 6.4 3.6 11.1 9 13.7 16.3-7.7-1.3-14-5.1-18.6-11.1-0.6 7.4-3.5 13.8-9 19.2-1.9-7.7-1.3-14.7 1.8-21.4-6.9 2.6-14.1 2.6-21.6 0.3 5.5-5.4 12-8.3 19.6-8.7z"
      />
      <path className="print-tomato__stem" d="M30.5 25.5c1-2.5 3.5-5.5 6.5-7.5l2 2.3c-2.5 1.7-4 3.7-4.7 6.5-1 1.7-3.5 1-3.8-1.3z" />
    </svg>
  )
}
