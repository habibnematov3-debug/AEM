import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'

import '../styles/tiles.css'

// One square tile with a diagonal band and two corners. Four of them, turned
// towards each other, make the diamond of the Ajou emblem. Every edge meets the
// next tile the same way in any rotation, so the pattern never breaks.
const BAND = 'M64 0H100V36L36 100H0V64Z'
const CORNERS = 'M0 0H36L0 36ZM100 100H64L100 64Z'

function hashSeed(value) {
  let hash = 2166136261
  for (const char of String(value)) {
    hash = Math.imul(hash ^ char.codePointAt(0), 16777619)
  }
  return hash >>> 0
}

function createRandom(seed) {
  let state = hashSeed(seed) || 1
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Turns of 90 degrees that make closed diamonds.
function diamondTurn(col, row) {
  return (col + row) % 2 === 0 ? 0 : 1
}

function buildTiles(cols, rows, seed, order) {
  const random = createRandom(seed)
  return Array.from({ length: cols * rows }, (_, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    const ordered = random() < order
    return {
      col,
      row,
      turn: ordered ? diamondTurn(col, row) : Math.floor(random() * 2),
      filled: random() < 0.16,
    }
  })
}

/**
 * Decorative tile pattern.
 * - `seed` makes the same event always get the same pattern.
 * - `order` (0-1) is how much of it resolves into diamonds.
 * - `settle` plays one wave on load, from scattered tiles to the pattern.
 * - `handleRef.current.turn(count)` turns random tiles; `turnAt(x, y)` turns the
 *   tile under a screen point.
 */
function TileField({ cols, rows, seed = 'aem', order = 0.7, settle = false, className = '', handleRef = null }) {
  const svgRef = useRef(null)
  const lastIndexRef = useRef(-1)
  const tiles = useMemo(() => buildTiles(cols, rows, seed, order), [cols, rows, seed, order])

  useEffect(() => {
    const svg = svgRef.current
    if (!settle || !svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }

    const spinners = svg.querySelectorAll('.tile__spin')
    const animations = tiles.map((tile, index) => {
      const from = tile.turn * 90 - 90 * (1 + ((tile.col * 7 + tile.row * 3) % 3))
      return spinners[index].animate(
        [
          { transform: `rotate(${from}deg)`, opacity: 0.35 },
          { transform: `rotate(${tile.turn * 90}deg)`, opacity: 1 },
        ],
        {
          duration: 900,
          delay: (tile.col + tile.row) * 45,
          easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
          fill: 'backwards',
        },
      )
    })
    return () => animations.forEach((animation) => animation.cancel())
  }, [settle, tiles])

  useImperativeHandle(handleRef, () => {
    function turnIndex(index) {
      const spinner = svgRef.current?.querySelectorAll('.tile__spin')[index]
      if (!spinner) return
      const next = Number(spinner.dataset.turn) + 1
      spinner.dataset.turn = String(next)
      spinner.style.transform = `rotate(${next * 90}deg)`
    }

    return {
      turn(count = 1) {
        for (let i = 0; i < count; i += 1) {
          turnIndex(Math.floor(Math.random() * tiles.length))
        }
      },
      turnAt(clientX, clientY) {
        const svg = svgRef.current
        const matrix = svg?.getScreenCTM()
        if (!matrix) return
        const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
        const col = Math.floor(point.x / 100)
        const row = Math.floor(point.y / 100)
        const index = col >= 0 && col < cols && row >= 0 && row < rows ? row * cols + col : -1
        if (index !== lastIndexRef.current && index >= 0) turnIndex(index)
        lastIndexRef.current = index
      },
    }
  }, [cols, rows, tiles])

  return (
    <svg
      ref={svgRef}
      className={`tile-field ${className}`}
      viewBox={`0 0 ${cols * 100} ${rows * 100}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {tiles.map((tile) => (
        <g key={`${tile.col}-${tile.row}`} transform={`translate(${tile.col * 100} ${tile.row * 100})`}>
          {tile.filled ? <rect className="tile__fill" width="100.5" height="100.5" /> : null}
          <g className="tile__spin" data-turn={tile.turn} style={{ transform: `rotate(${tile.turn * 90}deg)` }}>
            <path className="tile__band" d={BAND} />
            <path className="tile__corners" d={CORNERS} />
          </g>
        </g>
      ))}
    </svg>
  )
}

export default TileField
