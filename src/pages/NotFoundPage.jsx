import { Link } from 'react-router-dom'
import PageSEO from '../components/PageSEO'

function NotFoundPage() {
  return (
    <main className="not-found">
      <PageSEO title="Page not found" description="This page does not exist." path="/404" noindex />
      <p className="not-found__code">404</p>
      <h1 className="not-found__title">This page doesn&apos;t exist</h1>
      <p className="not-found__text">
        The link may be broken, or the event may have been removed.
      </p>
      <div className="not-found__actions">
        <Link to="/students" className="not-found__primary">Browse events</Link>
        <Link to="/" className="not-found__secondary">Sign in</Link>
      </div>
      <style>{`
        .not-found {
          min-height: 70vh; display: flex; flex-direction: column;
          align-items: center; justify-content: center; text-align: center;
          padding: 48px 20px; gap: 12px;
        }
        .not-found__code {
          margin: 0; font-size: .85rem; font-weight: 700; letter-spacing: .12em;
          color: var(--color-primary, #1d64b6);
        }
        .not-found__title { margin: 0; font-size: 2rem; font-weight: 800; }
        .not-found__text { margin: 0; color: var(--color-text-secondary, #555); }
        .not-found__actions { display: flex; gap: 12px; margin-top: 12px; flex-wrap: wrap; justify-content: center; }
        .not-found__primary, .not-found__secondary {
          padding: 10px 18px; border-radius: 10px; font-weight: 600; text-decoration: none;
        }
        .not-found__primary { background: #111827; color: #fff; }
        .not-found__secondary { border: 1px solid var(--color-border, #ddd); color: inherit; }
      `}</style>
    </main>
  )
}

export default NotFoundPage
