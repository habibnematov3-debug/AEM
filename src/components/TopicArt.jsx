import { memo } from 'react'

import { getCategoryKey } from '../constants/eventCategories'
import { getTopicLook } from '../constants/topicLooks'

/** The same event always gets the same numbers from 0 to 1. */
function makeRandom(text) {
  let state = [...String(text)].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7)
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0
    return ((state ^ (state >>> 13)) >>> 0) / 4294967296
  }
}

const range = (count) => Array.from({ length: count }, (_, index) => index)

/** Campus blocks seen from the same angle as the 3D map. */
function Blocks({ look, random }) {
  return [[300, 118], [196, 150], [92, 186], [322, 214], [212, 246]].map(([x, y]) => {
    const height = 34 + random() * 62
    const top = y - height
    return (
      <g key={x}>
        <path d={`M${x - 62} ${top}L${x} ${top + 31}V${y + 31}L${x - 62} ${y}Z`} fill={look.soft} />
        <path d={`M${x + 62} ${top}L${x} ${top + 31}V${y + 31}L${x + 62} ${y}Z`} fill={look.soft} opacity="0.55" />
        <path d={`M${x} ${top - 31}L${x + 62} ${top}L${x} ${top + 31}L${x - 62} ${top}Z`} fill={look.bright} />
      </g>
    )
  })
}

function Graph({ look, random }) {
  const points = range(6).map((index) => [index * 80, 236 - index * 26 - random() * 62])
  return (
    <>
      <path d={`${range(9).map((i) => `M${i * 50} 0V300`).join('')}${range(6).map((i) => `M0 ${i * 50 + 25}H400`).join('')}`} stroke={look.soft} strokeWidth="2" />
      <polyline points={points.map((point) => point.join()).join(' ')} fill="none" stroke={look.bright} strokeWidth="13" strokeLinejoin="round" strokeLinecap="round" />
      {points.slice(1, 5).map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="15" fill="#fff" />
      ))}
    </>
  )
}

function Circles({ look, random }) {
  const x = 150 + random() * 70
  return (
    <>
      <circle cx={x} cy="176" r="118" fill={look.soft} />
      <circle cx={x + 130} cy={100 + random() * 40} r="92" fill={look.bright} />
      <circle cx={x + 62} cy="232" r="58" fill="#fff" opacity="0.92" />
    </>
  )
}

function Bars({ look, random }) {
  return range(11).map((index) => {
    const height = 46 + random() * 186
    return (
      <rect key={index} x={16 + index * 34} y={158 - height / 2} width="20" height={height} rx="10" fill={index % 3 === 1 ? look.bright : index % 3 ? look.soft : '#fff'} />
    )
  })
}

function Lanes({ look, random }) {
  return (
    <>
      {range(5).map((index) => (
        <rect key={index} x={92 + index * 34} y={62 + index * 34} width="460" height="420" rx={190 - index * 26} fill="none" stroke={index % 2 ? look.soft : '#fff'} strokeWidth="12" />
      ))}
      <circle cx={104 + random() * 30} cy={196 + random() * 40} r="33" fill={look.bright} />
    </>
  )
}

function Rays({ look, random }) {
  return (
    <>
      {range(9).map((index) => (
        <path key={index} d="M200 330L172 -90H228Z" fill={look.soft} opacity={index % 2 ? 0.95 : 0.5} transform={`rotate(${index * 22 - 88} 200 330)`} />
      ))}
      {range(16).map((index) => (
        <rect key={index} x={random() * 390} y={random() * 230} width="15" height="15" rx={index % 2 ? 8 : 3} fill={index % 3 ? look.bright : '#fff'} transform={`rotate(${index * 23} 200 120)`} />
      ))}
    </>
  )
}

function Bricks({ look, random }) {
  return range(4).map((row) =>
    range(5).map((column) => {
      const x = column * 104 - (row % 2 ? 74 : 22)
      const y = 268 - row * 62
      const chance = random()
      if (row === 3 && chance > 0.45) return null
      const fill = chance > 0.72 ? look.bright : chance > 0.55 ? '#fff' : look.soft
      return (
        <g key={`${row}-${column}`} fill={fill}>
          <rect x={x + 14} y={y - 11} width="24" height="16" rx="4" />
          <rect x={x + 60} y={y - 11} width="24" height="16" rx="4" />
          <rect x={x} y={y} width="98" height="50" rx="7" />
        </g>
      )
    }),
  )
}

function Links({ look, random }) {
  const nodes = [[70, 210], [150, 110], [236, 214], [312, 92], [364, 196]].map(([x, y]) => [x + random() * 22, y + random() * 26])
  return (
    <>
      <path d={[[0, 1], [1, 2], [1, 3], [2, 3], [3, 4], [2, 4], [0, 2]].map(([a, b]) => `M${nodes[a]}L${nodes[b]}`).join('')} stroke={look.soft} strokeWidth="7" />
      {nodes.map(([x, y], index) => (
        <circle key={index} cx={x} cy={y} r={index % 2 ? 34 : 24} fill={index % 2 ? look.bright : '#fff'} />
      ))}
    </>
  )
}

const DRAWINGS = { general: Blocks, academic: Graph, culture: Circles, music: Bars, sports: Lanes, opening: Rays, workshop: Bricks, networking: Links }

/** A poster for events without their own picture: colour and drawing by topic. */
function TopicArt({ event }) {
  const key = getCategoryKey(event?.category)
  const look = getTopicLook(key)
  const draw = DRAWINGS[key] ?? Blocks
  const random = makeRandom(`${event?.id ?? ''}${event?.title ?? ''}`)
  // Half of a topic's posters are mirrored, so neighbours differ more.
  const mirror = random() > 0.5 ? 'translate(400) scale(-1 1)' : undefined

  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ background: look.base }}>
      <g transform={mirror}>{draw({ look, random })}</g>
    </svg>
  )
}

export default memo(TopicArt)
