import { useId, useState } from 'react'
import type { Dispatch } from 'react'
import type { BoardAction } from '../hooks/useBoard'
import { PrintTomato } from './PrintTomato'

type CalendarProps = {
  kind: 'monthly' | 'weekly'
  notes: Record<string, string>
  dispatch: Dispatch<BoardAction>
}

const WEEKDAYS = ['s', 'm', 't', 'w', 't', 'f', 's']

const keyOf = (day: Date) =>
  [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')

const words = (day: Date, options: Intl.DateTimeFormatOptions) =>
  day.toLocaleDateString('en-US', options).toLowerCase()

const daysFrom = (start: Date, count: number) =>
  Array.from(
    { length: count },
    (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  )

/** A month or a week. Whatever you write on a day shows on every calendar. */
export function CalendarCard({ kind, notes, dispatch }: CalendarProps) {
  const [today] = useState(() => new Date())
  const [offset, setOffset] = useState(0)
  const [picked, setPicked] = useState(today)
  const field = useId()
  const monthly = kind === 'monthly'

  const start = monthly
    ? new Date(today.getFullYear(), today.getMonth() + offset, 1)
    : new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() + offset * 7)
  const lead = monthly ? start.getDay() : 0
  const length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
  const first = new Date(start.getFullYear(), start.getMonth(), start.getDate() - lead)
  const days = daysFrom(first, monthly ? Math.ceil((lead + length) / 7) * 7 : 7)

  const write = (day: Date, text: string) => dispatch({ type: 'note', date: keyOf(day), text })
  const heading = monthly
    ? words(start, { month: 'long', year: 'numeric' })
    : `${words(days[0], { month: 'short', day: 'numeric' })} to ${words(days[6], { month: 'short', day: 'numeric' })}`

  return (
    <div className="calendar">
      <div className="calendar__top">
        <button
          type="button"
          aria-label={`Previous ${monthly ? 'month' : 'week'}`}
          onClick={() => setOffset(offset - 1)}
        >
          <svg viewBox="0 0 8 12">
            <path d="M7 1L1 6l6 5" />
          </svg>
        </button>
        <span aria-live="polite">{heading}</span>
        <button
          type="button"
          aria-label={`Next ${monthly ? 'month' : 'week'}`}
          onClick={() => setOffset(offset + 1)}
        >
          <svg viewBox="0 0 8 12">
            <path d="M1 1l6 5-6 5" />
          </svg>
        </button>
      </div>

      {monthly ? (
        <>
          <div className="month">
            {WEEKDAYS.map((letter, i) => (
              <span key={i} className="month__weekday" aria-hidden="true">
                {letter}
              </span>
            ))}
            {days.map((day) => {
              const key = keyOf(day)
              const isToday = key === keyOf(today)
              return (
                <button
                  key={key}
                  type="button"
                  className="month__day"
                  aria-label={words(day, { weekday: 'long', month: 'long', day: 'numeric' })}
                  aria-pressed={key === keyOf(picked)}
                  data-other={day.getMonth() !== start.getMonth()}
                  data-today={isToday}
                  data-picked={key === keyOf(picked) && !isToday}
                  data-noted={key in notes}
                  onClick={() => setPicked(day)}
                >
                  {isToday && <PrintTomato />}
                  <span>{day.getDate()}</span>
                </button>
              )
            })}
          </div>
          <div className="calendar__note">
            <span>{words(picked, { month: 'short', day: 'numeric' })}</span>
            <input
              aria-label="Note for this day"
              placeholder="anything on?"
              value={notes[keyOf(picked)] ?? ''}
              onChange={(e) => write(picked, e.target.value)}
            />
          </div>
        </>
      ) : (
        <ul className="week">
          {days.map((day) => (
            <li key={keyOf(day)} className="week__day" data-today={keyOf(day) === keyOf(today)}>
              <label htmlFor={field + keyOf(day)}>
                {words(day, { weekday: 'short' })} {day.getDate()}
              </label>
              <input
                id={field + keyOf(day)}
                value={notes[keyOf(day)] ?? ''}
                onChange={(e) => write(day, e.target.value)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
