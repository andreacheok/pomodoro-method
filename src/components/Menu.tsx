import { useState } from 'react'
import type { ReactNode } from 'react'
import type { CardKind } from '../data/cards'
import './Menu.css'

export type Sort = 'alpha' | 'latest' | 'earliest'

type GroupProps = {
  title: string
  open: boolean
  onToggle: () => void
  sub?: boolean
  children: ReactNode
}

/** A title with items under it. Minus means open, plus means closed. */
function Group({ title, open, onToggle, sub, children }: GroupProps) {
  return (
    <li className="menu__group" data-open={open} data-sub={sub}>
      <button type="button" className="menu__title" aria-expanded={open} onClick={onToggle}>
        <span className="menu__sign" aria-hidden="true" />
        {title}
      </button>
      <div className="menu__fold" inert={!open}>
        <ul>{children}</ul>
      </div>
    </li>
  )
}

type MenuProps = {
  onAdd: (kind: CardKind) => void
  sort: Sort
  onSort: (sort: Sort) => void
}

export function Menu({ onAdd, sort, onSort }: MenuProps) {
  const [open, setOpen] = useState({ calendar: false, todo: false, archive: false, sort: false })

  const group = (name: keyof typeof open) => ({
    open: open[name],
    onToggle: () => setOpen((old) => ({ ...old, [name]: !old[name] })),
  })
  const adds = (kind: CardKind) => (
    <li>
      <button type="button" className="menu__item" onClick={() => onAdd(kind)}>
        {kind}
      </button>
    </li>
  )
  const sorts = (name: Sort) => (
    <li>
      <button
        type="button"
        className="menu__item"
        aria-pressed={sort === name}
        onClick={() => onSort(name)}
      >
        {name}
      </button>
    </li>
  )

  return (
    <nav aria-label="Menu">
      <ul className="menu">
        <Group title="calendar" {...group('calendar')}>
          {adds('monthly')}
          {adds('weekly')}
        </Group>
        <Group title="to do" {...group('todo')}>
          {adds('list')}
          {adds('matrix')}
          {adds('sticky')}
        </Group>
        <Group title="archive" {...group('archive')}>
          <Group sub title="sort" {...group('sort')}>
            {sorts('alpha')}
            {sorts('latest')}
            {sorts('earliest')}
          </Group>
        </Group>
      </ul>
    </nav>
  )
}
