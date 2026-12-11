// Vercel Routing Middleware: rich link previews for shared event links.
//
// The site is a single-page app, so every URL returns the same generic HTML
// and Telegram, WhatsApp and other apps show the same AEM card for every
// event. For those link-preview bots only, this returns a tiny HTML page with
// the event's own title, date, place and poster. People always get the app.
import { next } from '@vercel/functions'

export const config = {
  matcher: '/events/:id',
}

const API_BASE_URL = process.env.VITE_API_BASE_URL || 'https://api.eventajou.uz'
const SITE_URL = 'https://www.eventajou.uz'
const DEFAULT_IMAGE = `${SITE_URL}/og-default.png`

const PREVIEW_BOTS = /telegrambot|whatsapp|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|vkshare|viber|pinterest|redditbot|applebot|embedly/i

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDate(isoDate) {
  if (!isoDate) return ''
  const date = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function previewImage(imageUrl) {
  if (typeof imageUrl === 'string' && /^https?:\/\//.test(imageUrl) && !/\.svg($|\?)/i.test(imageUrl)) {
    return imageUrl
  }
  return DEFAULT_IMAGE
}

export default async function middleware(request) {
  const userAgent = request.headers.get('user-agent') || ''
  if (!PREVIEW_BOTS.test(userAgent)) {
    return next()
  }

  const { pathname } = new URL(request.url)
  const match = pathname.match(/^\/events\/(\d+)\/?$/)
  if (!match) {
    return next()
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/events/${match[1]}/`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) {
      return next()
    }
    const event = await response.json()

    const time = (event.start_time || '').slice(0, 5)
    const when = [formatDate(event.event_date), time].filter(Boolean).join(', ')
    const description = [when, event.location].filter(Boolean).join(' · ')
    const summary = (event.description || '').slice(0, 160)
    const url = `${SITE_URL}/events/${match[1]}`
    const title = `${event.title} | AEM - Ajou Event Manager`
    const image = previewImage(event.image_url)

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(`${description}. ${summary}`)}" />
<link rel="canonical" href="${escapeHtml(url)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="AEM - Ajou Event Manager" />
<meta property="og:title" content="${escapeHtml(event.title)}" />
<meta property="og:description" content="${escapeHtml(`${description}${summary ? ` — ${summary}` : ''}`)}" />
<meta property="og:url" content="${escapeHtml(url)}" />
<meta property="og:image" content="${escapeHtml(image)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeHtml(event.title)}" />
<meta name="twitter:description" content="${escapeHtml(description)}" />
<meta name="twitter:image" content="${escapeHtml(image)}" />
</head>
<body>
<h1>${escapeHtml(event.title)}</h1>
<p>${escapeHtml(description)}</p>
<p>${escapeHtml(summary)}</p>
<p><a href="${escapeHtml(url)}">Open in AEM</a></p>
</body>
</html>`

    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=300',
      },
    })
  } catch {
    return next()
  }
}
