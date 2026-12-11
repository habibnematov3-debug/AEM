import { Link } from 'react-router-dom'

import { getLanguageLocale } from '../../i18n/translations'

// Browsers have weak Uzbek date data ("M12 16"), so Uzbek names are spelled out here.
const UZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']
const UZ_WEEKDAYS = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha']

function formatDay(value, languageCode, options) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  if (languageCode === 'uz') {
    return options.weekday ? UZ_WEEKDAYS[date.getDay()] : `${date.getDate()}-${UZ_MONTHS[date.getMonth()]}`
  }
  return date.toLocaleDateString(getLanguageLocale(languageCode), options)
}

function StatTile({ value, label, explanation, tone }) {
  return (
    <article className={`admin-overview__tile admin-overview__tile--${tone}`}>
      <strong className="admin-overview__value">{value}</strong>
      <span className="admin-overview__label">{label}</span>
      <p className="admin-overview__explanation">{explanation}</p>
    </article>
  )
}

function WeeklyActivity({ timeline, languageCode, t }) {
  const days = timeline.slice(-7)
  const totalJoins = days.reduce((sum, day) => sum + day.joins, 0)
  const totalCheckIns = days.reduce((sum, day) => sum + day.checkIns, 0)
  const maxJoins = Math.max(1, ...days.map((day) => day.joins))

  return (
    <article className="admin-overview__card">
      <h3>{t('adminPage.overview.activityTitle')}</h3>
      <p className="admin-overview__card-note">
        {totalJoins || totalCheckIns
          ? t('adminPage.overview.activitySummary', { joins: totalJoins, checkIns: totalCheckIns })
          : t('adminPage.overview.activityEmpty')}
      </p>
      <div className="admin-overview__bars" role="img" aria-label={t('adminPage.overview.activityAria', { joins: totalJoins })}>
        {days.map((day) => (
          <div key={day.date} className="admin-overview__bar-column">
            <span className="admin-overview__bar-count">{day.joins || ''}</span>
            <span
              className="admin-overview__bar"
              style={{ height: `${Math.max(4, (day.joins / maxJoins) * 100)}%` }}
            />
            <span className="admin-overview__bar-day">
              {formatDay(day.date, languageCode, { weekday: 'short' })}
            </span>
          </div>
        ))}
      </div>
    </article>
  )
}

function ListCard({ title, emptyText, items }) {
  return (
    <article className="admin-overview__card">
      <h3>{title}</h3>
      {items.length ? (
        <ul className="admin-overview__list">
          {items.map((item) => (
            <li key={item.key}>
              <div>
                {item.to ? <Link to={item.to}>{item.primary}</Link> : <strong>{item.primary}</strong>}
                <span>{item.secondary}</span>
              </div>
              <span className="admin-overview__list-side">{item.side}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="admin-overview__card-note">{emptyText}</p>
      )}
    </article>
  )
}

/**
 * Plain-language summary for admins: what needs attention, four numbers
 * with a one-line explanation each, sign-ups this week, and the latest activity.
 */
function AdminOverview({
  stats,
  activityTimeline,
  recentEvents,
  recentUsers,
  recentParticipations,
  languageCode,
  t,
  onReviewPending,
}) {
  if (!stats) {
    return null
  }

  const liveEvents = (stats.upcoming ?? 0) + (stats.inProgress ?? 0)
  const closedSignups = (stats.attended ?? 0) + (stats.noShows ?? 0)
  const turnout = closedSignups ? `${Math.round((stats.attended / closedSignups) * 100)}%` : '—'
  const shortDate = { day: 'numeric', month: 'short' }

  return (
    <section className="admin-overview" data-tour="admin-stats" aria-labelledby="admin-overview-title">
      <div className="admin-overview__header">
        <h2 id="admin-overview-title">{t('adminPage.overview.title')}</h2>
        <p>{t('adminPage.overview.subtitle')}</p>
      </div>

      {stats.pending > 0 ? (
        <div className="admin-overview__attention admin-overview__attention--warn">
          <span>{t('adminPage.overview.pendingAttention', { count: stats.pending })}</span>
          <button type="button" onClick={onReviewPending}>
            {t('adminPage.overview.reviewNow')}
          </button>
        </div>
      ) : (
        <div className="admin-overview__attention admin-overview__attention--ok">
          <span>{t('adminPage.overview.allCaughtUp')}</span>
        </div>
      )}

      <div className="admin-overview__tiles">
        <StatTile
          tone="blue"
          value={stats.users}
          label={t('adminPage.overview.usersLabel')}
          explanation={t('adminPage.overview.usersExplain')}
        />
        <StatTile
          tone="green"
          value={liveEvents}
          label={t('adminPage.overview.liveLabel')}
          explanation={t('adminPage.overview.liveExplain', { finished: stats.finished ?? 0 })}
        />
        <StatTile
          tone="violet"
          value={stats.joined}
          label={t('adminPage.overview.signupsLabel')}
          explanation={
            stats.waitlisted
              ? t('adminPage.overview.signupsExplainWaitlist', { count: stats.waitlisted })
              : t('adminPage.overview.signupsExplain')
          }
        />
        <StatTile
          tone="amber"
          value={turnout}
          label={t('adminPage.overview.turnoutLabel')}
          explanation={
            closedSignups
              ? t('adminPage.overview.turnoutExplain', { attended: stats.attended, total: closedSignups })
              : t('adminPage.overview.turnoutEmpty')
          }
        />
      </div>

      <div className="admin-overview__grid">
        <WeeklyActivity timeline={activityTimeline} languageCode={languageCode} t={t} />
        <ListCard
          title={t('adminPage.overview.newEvents')}
          emptyText={t('adminPage.noRecentEvents')}
          items={recentEvents.map((event) => ({
            key: event.id,
            to: `/events/${event.id}`,
            primary: event.title,
            secondary: event.creatorName,
            side: formatDay(event.eventDate, languageCode, shortDate),
          }))}
        />
        <ListCard
          title={t('adminPage.overview.newUsers')}
          emptyText={t('adminPage.noRecentUsers')}
          items={recentUsers.map((user) => ({
            key: user.id,
            primary: user.name,
            secondary: user.email,
            side: formatDay(user.createdAt, languageCode, shortDate),
          }))}
        />
        <ListCard
          title={t('adminPage.overview.latestSignups')}
          emptyText={t('adminPage.noRecentActivity')}
          items={recentParticipations.map((participation) => ({
            key: participation.id,
            primary: participation.userName,
            secondary: participation.eventTitle,
            side: formatDay(participation.joinedAt, languageCode, shortDate),
          }))}
        />
      </div>
    </section>
  )
}

export default AdminOverview
