import { useCallback, useRef, useState } from 'react'
import type { Dispatch, KeyboardEvent } from 'react'
import { MAX_POMODOROS, newId } from '../data/cards'
import type { Card, Task } from '../data/cards'
import type { BoardAction } from '../hooks/useBoard'
import { useRows } from '../hooks/useRows'
import { Grip, Plus } from './icons'
import { PrintTomato } from './PrintTomato'

type ListCardProps = {
  card: Card
  activeTask: string | null
  dispatch: Dispatch<BoardAction>
}

export function ListCard({ card, activeTask, dispatch }: ListCardProps) {
  const root = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState('')
  const id = card.id
  const move = useCallback(
    (task: string, lane: number, index: number) =>
      dispatch({ type: 'moveTask', card: id, task, lane, index }),
    [dispatch, id],
  )
  const { lifted, startDrag } = useRows(root, move)
  const { tasks } = card.lanes[0]

  const add = (after?: string) => {
    const task = newId()
    setFocused(task) // so the new row is ready to type in
    dispatch({ type: 'addTask', card: id, lane: 0, after, id: task })
  }

  const handleKey = (event: KeyboardEvent, task: Task, index: number) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && task.text.trim()) {
      add(task.done ? undefined : task.id)
    } else if (event.key === 'Backspace' && !task.text) {
      dispatch({ type: 'removeTask', card: id, task: task.id })
    } else if (event.altKey && step) {
      event.preventDefault()
      move(task.id, 0, Math.min(tasks.length - 1, Math.max(0, index + step)))
    }
  }

  return (
    <div className="rows list" ref={root}>
      <ul className="rows" data-lane={0}>
        {tasks.map((task, index) => {
          const name = task.text || 'this task'
          return (
            <li
              key={task.id}
              className="row"
              data-row={task.id}
              data-done={task.done}
              data-active={task.id === activeTask}
              data-lifted={task.id === lifted}
            >
              <span className="row__grip" onPointerDown={(e) => startDrag(e, task.id)}>
                <Grip />
              </span>
              <input
                type="checkbox"
                className="check"
                aria-label={`Done: ${name}`}
                checked={task.done}
                onChange={() => dispatch({ type: 'checkTask', card: id, task: task.id })}
              />
              <input
                className="row__text"
                aria-label="Task. Alt with the up and down arrows moves it."
                placeholder="something to do"
                value={task.text}
                autoFocus={task.id === focused}
                onChange={(e) =>
                  dispatch({ type: 'editTask', card: id, task: task.id, text: e.target.value })
                }
                onKeyDown={(e) => handleKey(e, task, index)}
                onBlur={() =>
                  !task.text.trim() && dispatch({ type: 'removeTask', card: id, task: task.id })
                }
              />
              <Pomodoros
                task={task}
                active={task.id === activeTask}
                onActivate={() => dispatch({ type: 'activate', task: task.id })}
                onGoal={(goal) => dispatch({ type: 'setGoal', card: id, task: task.id, goal })}
              />
            </li>
          )
        })}
      </ul>
      <button type="button" className="add" aria-label="Add a task" onClick={() => add()}>
        <Plus />
      </button>
    </div>
  )
}

type PomodorosProps = {
  task: Task
  active: boolean
  onActivate: () => void
  onGoal: (goal: number) => void
}

/** The tomato that ripens, how many are finished, and arrows for how many to do. */
function Pomodoros({ task, active, onActivate, onGoal }: PomodorosProps) {
  return (
    <div className="pomodoros">
      <button
        type="button"
        className="pomodoros__tomato"
        aria-pressed={active}
        aria-label="Work on this task"
        title={active ? 'The timer is on this task' : 'Work on this task'}
        onClick={onActivate}
      >
        <PrintTomato ripeness={task.finished / task.goal} />
      </button>
      <span className="pomodoros__count" title="Pomodoros finished">
        {task.finished}/{task.goal}
      </span>
      <span className="pomodoros__arrows">
        <button
          type="button"
          aria-label="One more pomodoro"
          disabled={task.goal >= MAX_POMODOROS}
          onClick={() => onGoal(task.goal + 1)}
        >
          <svg viewBox="0 0 12 8">
            <path d="M1 7l5-6 5 6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="One less pomodoro"
          disabled={task.goal <= 1}
          onClick={() => onGoal(task.goal - 1)}
        >
          <svg viewBox="0 0 12 8">
            <path d="M1 1l5 6 5-6" />
          </svg>
        </button>
      </span>
    </div>
  )
}
