import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive } from './components/Archive'
import { Card } from './components/Card'
import { Header } from './components/Header'
import { Menu } from './components/Menu'
import type { Sort } from './components/Menu'
import { PrintTomato } from './components/PrintTomato'
import { ThemeButton } from './components/ThemeButton'
import { Timer } from './components/Timer'
import { SIZES, newCard, titleOf } from './data/cards'
import type { CardKind } from './data/cards'
import { findSpot } from './helpers/findSpot'
import { glide } from './helpers/glide'
import { useBoard } from './hooks/useBoard'
import './App.css'

/** How long "undo" stays after deleting a card. */
const UNDO_TIME = 7000

function App() {
  const { board, dispatch } = useBoard()
  const workspace = useRef<HTMLElement>(null)
  const timer = useRef<HTMLDivElement>(null)
  const tomato = useRef<HTMLButtonElement>(null)
  const spin = useRef(0)
  const [tucked, setTucked] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [sort, setSort] = useState<Sort>('latest')
  const [search, setSearch] = useState('')
  const [fresh, setFresh] = useState('')

  const { cards, deleted } = board
  const open = cards.filter((card) => card.archivedAt === null)
  const archived = cards
    .filter((card) => card.archivedAt !== null)
    .filter((card) => titleOf(card).toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => {
      if (sort === 'alpha') return titleOf(a).localeCompare(titleOf(b))
      return (b.archivedAt! - a.archivedAt!) * (sort === 'latest' ? 1 : -1)
    })
  // While someone looks through the archive, the menu makes way for it.
  const browsing = expanded && (archived.length > 0 || search.trim() !== '')
  const activeTask = cards
    .flatMap((card) => card.lanes)
    .flatMap((lane) => lane.tasks)
    .find((task) => task.id === board.activeTask)

  /** Rolls the small tomato along as the archive scrolls. */
  const spinTomato = useCallback((distance: number) => {
    spin.current += distance * 1.2
    tomato.current?.style.setProperty('--spin', `${spin.current}deg`)
  }, [])
  const finishPomodoro = useCallback(() => dispatch({ type: 'pomodoro' }), [dispatch])

  useEffect(() => {
    if (!deleted) return
    const id = setTimeout(() => dispatch({ type: 'forget' }), UNDO_TIME)
    return () => clearTimeout(id)
  }, [deleted, dispatch])

  const addCard = (kind: CardKind) => {
    const spot = findSpot(workspace.current!, timer.current!, SIZES[kind])
    const card = newCard(kind, spot.x, spot.y)
    setFresh(card.id)
    dispatch({ type: 'add', card })
  }
  const deleteCard = (id: string) => glide(id, () => dispatch({ type: 'delete', card: id }))
  const minimizeCard = (id: string) =>
    glide(id, () => {
      setFresh('')
      if (cards.every((card) => card.archivedAt === null)) setExpanded(false)
      dispatch({ type: 'archive', card: id, now: Date.now() })
    })
  const restoreCard = (id: string, point?: { x: number; y: number }) => {
    const card = cards.find((c) => c.id === id)!
    const { x, y } = point ?? card
    const put = () => {
      setFresh('')
      dispatch({ type: 'restore', card: id, x, y })
    }
    // A dropped card is already flying. One put back with + still has to.
    if (point) put()
    else glide(id, put)
  }

  return (
    <div className="page" data-tucked={tucked} data-browsing={browsing}>
      <div className="top">
        <Header />
        <p className="top__links">
          <ThemeButton />
          {/* These don't open anything yet. */}
          <span>settings</span>
          <span>about</span>
        </p>
      </div>

      <aside className="side">
        <button
          ref={tomato}
          type="button"
          className="side__tomato"
          aria-expanded={!tucked}
          aria-label={tucked ? 'Open the menu' : 'Tuck the menu away'}
          onClick={() => setTucked(!tucked)}
        >
          {/* Only this part squashes. If the button did, its top would slip away mid-click. */}
          <span className="side__squash">
            <PrintTomato />
          </span>
        </button>

        <div className="side__rest" inert={tucked}>
          <div className="side__menu" inert={browsing}>
            <Menu onAdd={addCard} sort={sort} onSort={setSort} />
          </div>
          <label className="search">
            <svg viewBox="0 0 24 18" aria-hidden="true">
              <circle cx="7.5" cy="7.5" r="7" />
              <path d="M13 12l10 6" />
            </svg>
            <input
              type="search"
              placeholder="search by title"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <Archive
            cards={archived}
            searching={search.trim() !== ''}
            expanded={expanded}
            onExpand={setExpanded}
            onSpin={spinTomato}
            onRestore={restoreCard}
            onDelete={deleteCard}
          />
        </div>
      </aside>

      <div className="page__timer" ref={timer}>
        <Timer task={activeTask?.text} onPomodoro={finishPomodoro} />
      </div>

      <main className="workspace" ref={workspace} aria-label="Workspace">
        {open.map((card) => (
          <Card
            key={card.id}
            card={card}
            board={board}
            dispatch={dispatch}
            fresh={card.id === fresh}
            onMinimize={() => minimizeCard(card.id)}
            onDelete={() => deleteCard(card.id)}
          />
        ))}
      </main>

      {deleted && (
        <p className="undo" role="status">
          deleted {titleOf(deleted)}
          <button type="button" onClick={() => dispatch({ type: 'undo' })}>
            undo
          </button>
        </p>
      )}
    </div>
  )
}

export default App
