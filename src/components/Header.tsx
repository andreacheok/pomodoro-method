import { Fragment, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useWeather } from '../hooks/useWeather'
import './Header.css'

type WordsProps = {
  text: string
  /** Which word this starts at. Later words sharpen later. */
  order: number
  /** Joining words, like "today is". */
  small?: boolean
}

/** Words that sharpen into focus one after another. */
function Words({ text, order, small }: WordsProps) {
  return (
    <span className={small ? 'words--small' : 'words'}>
      {text.split(' ').map((word, i) => (
        <Fragment key={word}>
          {i > 0 && ' '}
          <span className="word" style={{ '--order': order + i, '--nth': i } as CSSProperties}>
            {word}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

/** False until the font has arrived, so nobody misses the words fading in. */
function useFont() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    document.fonts.load("1em 'Kaisei Tokumin'").finally(() => setReady(true))
  }, [])
  return ready
}

export function Header() {
  const now = useNow()
  const weather = useWeather()
  const ready = useFont()

  const evening = now.getHours() >= 18 || now.getHours() < 5
  const part = (options: Intl.DateTimeFormatOptions) =>
    now.toLocaleDateString('en-US', options).toLowerCase()
  const month = part({ month: 'short' })
  const date = `${part({ weekday: 'long' })}, ${month === 'may' ? month : `${month}.`} ${now.getDate()}, ${now.getFullYear()}`
  const skyWords = weather?.sky ? weather.sky.split(' ').length : 0

  return (
    <header className="header">
      <h1 className="header__line">
        {ready && (
          <>
            <Words small text={evening ? 'tonight is' : 'today is'} order={0} />{' '}
            <Words text={date} order={2} />
          </>
        )}
      </h1>
      {/* The second line waits for the weather, then sharpens in the same way. */}
      <p className="header__line">
        {ready && weather && (
          <>
            {weather.sky && <Words text={weather.sky} order={3} />}{' '}
            <Words small text="in" order={3 + skyWords} />{' '}
            <Words text={weather.place} order={4 + skyWords} />
          </>
        )}
      </p>
    </header>
  )
}
