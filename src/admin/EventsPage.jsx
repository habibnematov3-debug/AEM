import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { EventArt } from '../components/EventPoster'
import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import { useAdmin } from './AdminContext'
import { getChecks, getStatus, matchesTab, matchesText, sortForTab } from './adminEvents'
import { Checks, EventLine, PageHead, SearchField, SlimButton, StatusTag, Tabs } from './parts'
import { useWhenText } from './useWhenText'

const TABS = ['pending', 'live', 'rejected', 'finished', 'all']
const PAGE_SIZE = 50

function EventsPage() {
  const { t } = useI18n()
  const whenText = useWhenText()
  const isPhone = useIsPhone()
  const { addEvent, approveMany, askDelete, events, openEvent, timetables } = useAdmin()
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(() => new Set())
  // A computer always has the checkboxes; on a phone they come when asked for.
  const [isPicking, setIsPicking] = useState(false)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [isBusy, setIsBusy] = useState(false)

  const counts = useMemo(
    () => Object.fromEntries(TABS.map((tab) => [tab, (events ?? []).filter((event) => matchesTab(event, tab)).length])),
    [events],
  )
  // Without a choice in the address, open what needs work first.
  const tab = TABS.includes(searchParams.get('tab')) ? searchParams.get('tab') : counts.pending ? 'pending' : 'live'
  const list = useMemo(
    () =>
      sortForTab(
        (events ?? []).filter(
          (event) => matchesTab(event, tab) && matchesText([event.title, event.location, event.creatorName], query),
        ),
        tab,
      ),
    [events, query, tab],
  )
  const shown = list.slice(0, limit)
  // Only rows on screen can be chosen, so nothing hidden is deleted.
  const chosen = shown.filter((event) => selected.has(event.id))
  const chosenPending = chosen.filter((event) => event.moderationStatus === 'pending')

  function changeTab(next) {
    setSelected(new Set())
    setLimit(PAGE_SIZE)
    setSearchParams(
      (params) => {
        params.set('tab', next)
        return params
      },
      { replace: true },
    )
  }

  function toggle(id) {
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  async function handleApprove() {
    setIsBusy(true)
    await approveMany(chosenPending)
    stopPicking()
    setIsBusy(false)
  }

  function stopPicking() {
    setSelected(new Set())
    setIsPicking(false)
  }

  const countText = (event) => (event.capacity ? `${event.joinedCount} / ${event.capacity}` : String(event.joinedCount))
  const renderCheckbox = (event) => (
    <input type="checkbox" aria-label={t('admin.events.select', { title: event.title })} checked={selected.has(event.id)} onChange={() => toggle(event.id)} />
  )

  return (
    <>
      <PageHead title={t('admin.events.title')}>
        <SlimButton isPrimary icon="plus" label={t('admin.addEvent')} onClick={() => addEvent()} />
      </PageHead>

      <div className="adm-tools">
        <Tabs
          label={t('admin.events.state')}
          value={tab}
          onChange={changeTab}
          options={TABS.map((value) => ({ value, label: t(`admin.tabs.${value}`), count: counts[value] }))}
        />
        <SearchField value={query} onChange={setQuery} placeholder={t('admin.events.search')} />
        {isPhone && shown.length ? (
          <button type="button" className="adm-button" onClick={() => (isPicking ? stopPicking() : setIsPicking(true))}>
            {t(isPicking ? 'admin.cancel' : 'admin.events.pick')}
          </button>
        ) : null}
      </div>

      {chosen.length ? (
        <div className="adm-bulk">
          <span>{t('admin.events.selected', { count: chosen.length })}</span>
          {chosenPending.length ? (
            <button type="button" className="adm-button adm-button--primary" disabled={isBusy} onClick={handleApprove}>
              {t('admin.events.approveSelected')} ({chosenPending.length})
            </button>
          ) : null}
          <button
            type="button"
            className="adm-button adm-button--danger"
            disabled={isBusy}
            onClick={() => askDelete(chosen, stopPicking)}
          >
            {t('admin.events.deleteSelected')}
          </button>
        </div>
      ) : null}

      {!events ? (
        <div className="adm-skeleton" aria-label={t('common.loadingPage')} />
      ) : shown.length && isPhone ? (
        <ul className="adm-lines">
          {shown.map((event) => (
            <EventLine
              key={event.id}
              event={event}
              checks={getChecks(event, events, timetables)}
              mark={isPicking ? renderCheckbox(event) : null}
              note={
                <>
                  {/* The name of the tab says the rest. */}
                  {(tab === 'all' && getStatus(event) !== 'live') || getStatus(event) === 'now' ? <StatusTag event={event} /> : null}
                  <span className="adm-line__people">
                    {t('admin.people.title')}: {countText(event)}
                  </span>
                </>
              }
              onOpen={() => (isPicking ? toggle(event.id) : openEvent(event.id))}
            />
          ))}
        </ul>
      ) : shown.length ? (
        <table className="adm-table adm-table--events">
          <thead>
            <tr>
              <th className="adm-table__check">
                <input
                  type="checkbox"
                  aria-label={t('admin.events.selectAll')}
                  checked={chosen.length === shown.length}
                  onChange={() => setSelected(chosen.length === shown.length ? new Set() : new Set(shown.map((event) => event.id)))}
                />
              </th>
              <th>{t('admin.events.event')}</th>
              <th>{t('admin.events.when')}</th>
              <th>{t('admin.events.place')}</th>
              <th>{t('admin.events.people')}</th>
              <th>{t('admin.events.state')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((event) => (
              <tr key={event.id} className={selected.has(event.id) ? 'is-selected' : undefined}>
                <td className="adm-table__check">{renderCheckbox(event)}</td>
                <td className="adm-table__main">
                  <div className="adm-event-cell">
                    <EventArt event={event} />
                    <div>
                      <button type="button" className="adm-link" onClick={() => openEvent(event.id)}>
                        {event.title}
                      </button>
                      <span className="adm-quiet">{event.creatorName}</span>
                      <Checks checks={getChecks(event, events, timetables)} />
                    </div>
                  </div>
                </td>
                <td className="adm-table__nowrap">{whenText(event)}</td>
                <td>{event.location}</td>
                <td className="adm-table__nowrap">{countText(event)}</td>
                <td>
                  <StatusTag event={event} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="adm-empty">{t(query ? 'admin.nothingFound' : 'admin.events.empty')}</p>
      )}

      {list.length > limit ? (
        <button type="button" className="adm-button adm-more" onClick={() => setLimit(limit + PAGE_SIZE)}>
          {t('admin.showMore', { count: list.length - limit })}
        </button>
      ) : null}
    </>
  )
}

export default EventsPage
