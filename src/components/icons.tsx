/** Six dots to grab a row by. */
export function Grip() {
  return (
    <svg viewBox="0 0 8 26" aria-hidden="true">
      {[8, 13, 18].map((y) => (
        <g key={y}>
          <circle cx="2" cy={y} r="1" />
          <circle cx="6" cy={y} r="1" />
        </g>
      ))}
    </svg>
  )
}

export function Plus() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 1v12M1 7h12" />
    </svg>
  )
}
