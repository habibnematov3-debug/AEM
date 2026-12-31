import './cabinet.css'

function Notice({ notice }) {
  return (
    <div className="cab-notice-area" role="status">
      {notice ? (
        <p key={notice.id} className={notice.isError ? 'cab-notice cab-notice--error' : 'cab-notice'}>
          {notice.text}
        </p>
      ) : null}
    </div>
  )
}

export default Notice
