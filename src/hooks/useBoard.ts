import { useEffect, useReducer } from 'react'
import { MAX_POMODOROS, newTask } from '../data/cards'
import type { Card, Task } from '../data/cards'

/** Everything that is remembered between visits, saved in this browser only. */
export type Board = {
  cards: Card[]
  /** Calendar notes by date, like "2026-12-26". All calendars share them. */
  notes: Record<string, string>
  /** The task the timer is working on. */
  activeTask: string | null
  /** The last deleted card, kept for a moment so it can be undone. */
  deleted: Card | null
}

export type BoardAction =
  | { type: 'add'; card: Card }
  | { type: 'rename'; card: string; title: string }
  | { type: 'write'; card: string; text: string }
  | { type: 'place'; card: string; x: number; y: number }
  | { type: 'resize'; card: string; x: number; y: number; width: number; height: number }
  | { type: 'raise'; card: string }
  | { type: 'archive'; card: string; now: number }
  | { type: 'restore'; card: string; x: number; y: number }
  | { type: 'delete'; card: string }
  | { type: 'undo' }
  | { type: 'forget' }
  | { type: 'relabel'; card: string; lane: number; label: string }
  | { type: 'addTask'; card: string; lane: number; after?: string; id: string }
  | { type: 'removeTask'; card: string; task: string }
  | { type: 'editTask'; card: string; task: string; text: string }
  | { type: 'checkTask'; card: string; task: string }
  | { type: 'setGoal'; card: string; task: string; goal: number }
  | { type: 'moveTask'; card: string; task: string; lane: number; index: number }
  | { type: 'activate'; task: string }
  | { type: 'pomodoro' }
  | { type: 'note'; date: string; text: string }

const STORAGE_KEY = 'pomodoro-board'
const EMPTY: Board = { cards: [], notes: {}, activeTask: null, deleted: null }

function load(): Board {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? { ...EMPTY, ...JSON.parse(saved), deleted: null } : EMPTY
  } catch {
    return EMPTY
  }
}

const topOf = (cards: Card[]) => Math.max(0, ...cards.map((card) => card.z)) + 1

const hasTask = (card: Card, task: string) =>
  card.lanes.some((lane) => lane.tasks.some((t) => t.id === task))

function reducer(board: Board, action: BoardAction): Board {
  const change = (id: string, update: (card: Card) => Card): Board => ({
    ...board,
    cards: board.cards.map((card) => (card.id === id ? update(card) : card)),
  })
  const changeTask = (id: string, task: string, update: (task: Task) => Task) =>
    change(id, (card) => ({
      ...card,
      lanes: card.lanes.map((lane) => ({
        ...lane,
        tasks: lane.tasks.map((t) => (t.id === task ? update(t) : t)),
      })),
    }))

  switch (action.type) {
    case 'add':
      return { ...board, cards: [...board.cards, { ...action.card, z: topOf(board.cards) }] }
    case 'rename':
      return change(action.card, (card) => ({ ...card, title: action.title }))
    case 'write':
      return change(action.card, (card) => ({ ...card, text: action.text }))
    case 'place':
      return change(action.card, (card) => ({ ...card, x: action.x, y: action.y }))
    case 'resize': {
      const { x, y, width, height } = action
      return change(action.card, (card) => ({ ...card, x, y, width, height }))
    }
    case 'raise':
      return change(action.card, (card) =>
        card.z === topOf(board.cards) - 1 ? card : { ...card, z: topOf(board.cards) },
      )
    case 'archive':
      return change(action.card, (card) => ({ ...card, archivedAt: action.now }))
    case 'restore':
      return change(action.card, (card) => ({
        ...card,
        archivedAt: null,
        x: action.x,
        y: action.y,
        z: topOf(board.cards),
      }))
    case 'delete': {
      const deleted = board.cards.find((card) => card.id === action.card) ?? null
      return { ...board, deleted, cards: board.cards.filter((card) => card !== deleted) }
    }
    case 'undo':
      return board.deleted
        ? { ...board, cards: [...board.cards, board.deleted], deleted: null }
        : board
    case 'forget':
      return { ...board, deleted: null }
    case 'relabel':
      return change(action.card, (card) => ({
        ...card,
        lanes: card.lanes.map((lane, i) =>
          i === action.lane ? { ...lane, label: action.label } : lane,
        ),
      }))
    case 'addTask':
      return change(action.card, (card) => ({
        ...card,
        lanes: card.lanes.map((lane, i) => {
          if (i !== action.lane) return lane
          const tasks = [...lane.tasks]
          const after = tasks.findIndex((task) => task.id === action.after)
          const firstDone = tasks.findIndex((task) => task.done)
          const end = firstDone < 0 ? tasks.length : firstDone
          tasks.splice(after < 0 ? end : after + 1, 0, newTask(action.id))
          return { ...lane, tasks }
        }),
      }))
    case 'removeTask': {
      const next = change(action.card, (card) => ({
        ...card,
        lanes: card.lanes.map((lane) => ({
          ...lane,
          tasks: lane.tasks.filter((task) => task.id !== action.task),
        })),
      }))
      return next.activeTask === action.task ? { ...next, activeTask: null } : next
    }
    case 'editTask':
      return changeTask(action.card, action.task, (task) => ({ ...task, text: action.text }))
    case 'setGoal':
      return changeTask(action.card, action.task, (task) => ({
        ...task,
        goal: Math.min(MAX_POMODOROS, Math.max(1, action.goal)),
      }))
    case 'checkTask':
      // Checked tasks sink to the bottom. Unchecked ones rejoin the others.
      return change(action.card, (card) => ({
        ...card,
        lanes: card.lanes.map((lane) => {
          const task = lane.tasks.find((t) => t.id === action.task)
          if (!task) return lane
          const others = lane.tasks.filter((t) => t !== task)
          const flipped = { ...task, done: !task.done }
          const open = others.filter((t) => !t.done)
          const done = others.filter((t) => t.done)
          const tasks = flipped.done ? [...open, ...done, flipped] : [...open, flipped, ...done]
          return { ...lane, tasks }
        }),
      }))
    case 'moveTask':
      return change(action.card, (card) => {
        const task = card.lanes.flatMap((lane) => lane.tasks).find((t) => t.id === action.task)
        if (!task) return card
        return {
          ...card,
          lanes: card.lanes.map((lane, i) => {
            const tasks = lane.tasks.filter((t) => t !== task)
            if (i === action.lane) tasks.splice(action.index, 0, task)
            return { ...lane, tasks }
          }),
        }
      })
    case 'activate':
      return { ...board, activeTask: board.activeTask === action.task ? null : action.task }
    case 'pomodoro': {
      const task = board.activeTask
      const card = task && board.cards.find((c) => hasTask(c, task))
      if (!task || !card) return board
      return changeTask(card.id, task, (t) => ({ ...t, finished: t.finished + 1 }))
    }
    case 'note': {
      const notes = { ...board.notes, [action.date]: action.text }
      if (!action.text) delete notes[action.date]
      return { ...board, notes }
    }
  }
}

export function useBoard() {
  const [board, dispatch] = useReducer(reducer, undefined, load)

  useEffect(() => {
    // Wait for a pause, so dragging a card doesn't save on every pixel.
    const save = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(board))
      } catch {
        // Private windows can refuse storage. The board still works for this visit.
      }
    }
    const id = setTimeout(save, 250)
    window.addEventListener('pagehide', save)
    return () => {
      clearTimeout(id)
      window.removeEventListener('pagehide', save)
    }
  }, [board])

  return { board, dispatch }
}
