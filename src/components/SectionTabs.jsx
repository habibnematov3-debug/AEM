import { useEffect, useRef, useState } from 'react'

import '../styles/events-wall.css'
import '../styles/group-posts.css'

/** The sections of a page. `tabs`: [{ value, label, count }]. */
function SectionTabs({ tabs, value, onChange, label }) {
  const rowRef = useRef(null)
  const [hasMore, setHasMore] = useState(false)
  const look = () => setHasMore(rowRef.current.scrollWidth - rowRef.current.clientWidth - rowRef.current.scrollLeft > 6)

  // Long names do not fit a phone, so the open section scrolls into view.
  useEffect(() => {
    const row = rowRef.current
    const button = row.querySelector('[aria-pressed="true"]')
    if (button) row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2
    look()
  }, [value])

  return (
    <div className={hasMore ? 'section-tabs section-tabs--more' : 'section-tabs'} data-tour="tabs" ref={rowRef} onScroll={look}>
      <div className="segmented" role="group" aria-label={label}>
        {tabs.map((tab) => (
          <button key={tab.value} type="button" aria-pressed={tab.value === value} onClick={() => onChange(tab.value)}>
            {tab.label}
            {tab.count ? <span className="section-tabs__count">{tab.count}</span> : null}
          </button>
        ))}
      </div>
    </div>
  )
}

export default SectionTabs
