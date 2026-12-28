import { useCallback, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { newId } from '../data/cards'
import type { Card } from '../data/cards'
import type { BoardAction } from '../hooks/useBoard'
import { useRows } from '../hooks/useRows'
import { Grip, Plus } from './icons'

/** Four boxes. Labels and tasks are all editable, and tasks drag between boxes. */
export function MatrixCard({ card, dispatch }: { card: Card; dispatch: Dispatch<BoardAction> }) {
  const root = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState('')
  const id = card.id
  const move = useCallback(
    (task: string, lane: number, index: number) =>
      dispatch({ type: 'moveTask', card: id, task, lane, index }),
    [dispatch, id],
  )
  const { lifted, startDrag } = useRows(root, move)

  const add = (lane: number, after?: string) => {
    const task = newId()
    setFocused(task)
    dispatch({ type: 'addTask', card: id, lane, after, id: task })
  }

  return (
    <div className="matrix" ref={root}>
      {card.lanes.map(({ label, tasks }, lane) => (
        <section key={lane} className="matrix__box" data-empty={tasks.length === 0}>
          <input
            className="matrix__label"
            aria-label="Box label"
            placeholder="label"
            value={label}
            onChange={(e) =>
              dispatch({ type: 'relabel', card: id, lane, label: e.target.value })
            }
          />
          <ul className="rows" data-lane={lane}>
            {tasks.map((task) => (
              <li
                key={task.id}
                className="row"
                data-row={task.id}
                data-lifted={task.id === lifted}
              >
                <span className="row__grip" onPointerDown={(e) => startDrag(e, task.id)}>
                  <Grip />
                </span>
                <input
                  className="row__text"
                  aria-label={`Task in ${label}`}
                  value={task.text}
                  autoFocus={task.id === focused}
                  onChange={(e) =>
                    dispatch({ type: 'editTask', card: id, task: task.id, text: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && task.text.trim()) {
                      add(lane, task.id)
                    } else if (e.key === 'Backspace' && !task.text) {
                      dispatch({ type: 'removeTask', card: id, task: task.id })
                    }
                  }}
                  onBlur={() =>
                    !task.text.trim() && dispatch({ type: 'removeTask', card: id, task: task.id })
                  }
                />
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="add"
            aria-label={`Add a task to ${label}`}
            onClick={() => add(lane)}
          >
            <Plus />
          </button>
        </section>
      ))}
    </div>
  )
}
