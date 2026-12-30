import { useEffect, useRef } from 'react'

import '../styles/events-wall.css'
import '../styles/group-posts.css'

/** The sections of a page. `tabs`: [{ value, label, count }]. */
function SectionTabs({ tabs, value, onChange, label }) {
  const rowRef = useRef(null)

  // Long names do not fit a phone, so the open section scrolls into view.
  useEffect(() => {
    const row = rowRef.current
    const button = row.querySelector('[aria-pressed="true"]')
    if (button) row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2
  }, [value])

  return (
    <div className="section-tabs" ref={rowRef}>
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
