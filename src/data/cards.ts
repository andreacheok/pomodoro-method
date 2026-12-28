/** What a card is, and the starting contents of each kind. */

export type CardKind = 'monthly' | 'weekly' | 'list' | 'matrix' | 'sticky'

export type Task = {
  id: string
  text: string
  done: boolean
  /** How many pomodoros it should take, and how many are finished. */
  goal: number
  finished: number
}

/** A list has one lane. A matrix has four, one for each box. */
export type Lane = { label: string; tasks: Task[] }

export type Card = {
  id: string
  kind: CardKind
  title: string
  lanes: Lane[]
  /** Only used by sticky notes. */
  text: string
  /** Where it sits in the workspace, and which card is on top. */
  x: number
  y: number
  z: number
  /** Only set once a corner has been dragged. Until then SIZES is used. */
  width?: number
  height?: number
  /** When it was minimized, or null while it is in the workspace. */
  archivedAt: number | null
}

/** The size each card starts at in pixels. */
export const SIZES: Record<CardKind, { width: number; height: number }> = {
  monthly: { width: 340, height: 430 },
  weekly: { width: 340, height: 413 },
  list: { width: 260, height: 290 },
  matrix: { width: 320, height: 300 },
  sticky: { width: 200, height: 190 },
}

/** The smallest each card can be dragged to, so nothing inside gets squashed. */
export const SMALLEST: typeof SIZES = {
  monthly: { width: 250, height: 330 },
  weekly: { width: 220, height: 270 },
  list: { width: 230, height: 170 },
  matrix: { width: 280, height: 240 },
  sticky: { width: 170, height: 130 },
}

/** The grey title shown until you type your own. */
export const PLACEHOLDERS: Record<CardKind, string> = {
  monthly: 'untitled month',
  weekly: 'untitled week',
  list: 'untitled list',
  matrix: 'untitled matrix',
  sticky: 'untitled sticky',
}

export const MAX_POMODOROS = 12

export const newId = () => Math.random().toString(36).slice(2, 10)

export const newTask = (id: string): Task => ({
  id,
  text: '',
  done: false,
  goal: 1,
  finished: 0,
})

export function newCard(kind: CardKind, x: number, y: number): Card {
  const labels = { matrix: ['do', 'delegate', 'schedule', 'delete'], list: [''] }
  const lanes = kind === 'list' || kind === 'matrix' ? labels[kind] : []
  return {
    id: newId(),
    kind,
    title: '',
    lanes: lanes.map((label) => ({ label, tasks: [] })),
    text: '',
    x,
    y,
    z: 0,
    archivedAt: null,
  }
}

/** The title to show and sort by, even when nothing has been typed. */
export const titleOf = (card: Card) => card.title.trim() || PLACEHOLDERS[card.kind]

/** A one-line taste of what is inside, for cards in the archive. */
export function previewOf(card: Card) {
  if (card.kind === 'sticky') return card.text.trim() || 'blank'
  if (card.kind === 'monthly' || card.kind === 'weekly') return `${card.kind} calendar`
  const tasks = card.lanes.flatMap((lane) => lane.tasks).filter((task) => task.text.trim())
  return tasks.map((task) => task.text).join(', ') || 'nothing in it yet'
}
