import '../styles/season.css'

// Fixed numbers: the pieces must not jump when the page draws again.
const PIECES = Array.from({ length: 30 }, (_, index) => ({
  '--x': `${(index * 37 + 11) % 100}%`,
  '--size': `${5 + ((index * 5) % 7)}px`,
  '--drift': `${((index * 29) % 90) - 45}px`,
  '--time': `${9 + ((index * 7) % 9)}s`,
  '--wait': `${-((index * 13) % 18)}s`,
}))

/** Snow in winter and petals in spring, over the picture it is put in. */
function SeasonFall({ season }) {
  if (!season) return null
  return (
    <div className={`season season--${season}`} aria-hidden="true">
      {PIECES.map((style, index) => (
        <i key={index} style={style} />
      ))}
    </div>
  )
}

export default SeasonFall
