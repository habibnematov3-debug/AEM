import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'

import {
  fetchAuthProviders,
  getDefaultRouteForRole,
  getGoogleClientId,
  requestPasswordReset,
  resendSignUpCode,
  signUpUser,
  warmUpBackend,
} from '../api/aemApi'
import EmailCodeForm from '../components/EmailCodeForm'
import NewPasswordField from '../components/NewPasswordField'
import PageSEO from '../components/PageSEO'
import TileField from '../components/TileField'
import { useI18n } from '../i18n/LanguageContext'
import { forgetPendingCode, readPendingCode, rememberPendingCode } from '../utils/pendingCode'
import '../styles/auth.css'

const initialSignIn = { email: '', password: '' }
const initialSignUp = { fullName: '', email: '', password: '' }
const MODES = ['signin', 'signup', 'reset']
const GOOGLE_SCRIPT_ID = 'google-identity-services'

function loadGoogleIdentityScript(languageCode = 'en') {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('GOOGLE_SIGNIN_UNAVAILABLE'))
  }

  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google)
  }

  const existingScript = document.getElementById(GOOGLE_SCRIPT_ID)
  if (existingScript) {
    return new Promise((resolve, reject) => {
      existingScript.addEventListener('load', () => resolve(window.google), { once: true })
      existingScript.addEventListener(
        'error',
        () => reject(new Error('GOOGLE_SIGNIN_LOAD_FAILED')),
        { once: true },
      )
    })
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.id = GOOGLE_SCRIPT_ID
    // hl= makes Google draw the button in the site language from the first frame.
    script.src = `https://accounts.google.com/gsi/client?hl=${encodeURIComponent(languageCode)}`
    script.async = true
    script.defer = true
    script.onload = () => resolve(window.google)
    script.onerror = () => reject(new Error('GOOGLE_SIGNIN_LOAD_FAILED'))
    document.head.appendChild(script)
  })
}

// The API names the problem; the page says it in the visitor's language.
function describeError(error, t) {
  const { code, password, retry_after: retryAfter } = error?.payload ?? {}
  if (code === 'rate_limited') {
    const minutes = Math.ceil(retryAfter / 60)
    return minutes < 90
      ? t('auth.codeErrors.rate_limited_minutes', { count: minutes })
      : t('auth.codeErrors.rate_limited_hours', { count: Math.ceil(minutes / 60) })
  }
  if (code) return t(`auth.codeErrors.${code}`)
  if (password) return t('auth.codeErrors.password_rejected')
  return error?.message
}

function AuthPage({ currentUser, onSignIn, onGoogleSignIn, onConfirmSignUp, onConfirmPasswordReset }) {
  const { t, languageCode } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  // After signing in, return to the page that sent the visitor here
  // (for example a shared event link). Only same-site paths are allowed.
  const redirectParam = searchParams.get('redirect') || ''
  const safeRedirect = /^\/(?!\/)/.test(redirectParam) ? redirectParam : ''
  const routeAfterAuth = (role) => safeRedirect || getDefaultRouteForRole(role)
  const googleButtonRef = useRef(null)
  const mode = MODES.includes(searchParams.get('mode')) ? searchParams.get('mode') : 'signin'
  const tilesRef = useRef(null)
  const [signInData, setSignInData] = useState(initialSignIn)
  const [signUpData, setSignUpData] = useState(initialSignUp)
  const [resetEmail, setResetEmail] = useState('')
  // A sign-up or reset waiting for the code from the email: { mode, verificationId, email, sentAt }.
  const [pendingCode, setPendingCode] = useState(readPendingCode)
  const isCodeStep = pendingCode?.mode === mode
  const [showSignInPassword, setShowSignInPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  const [authProvidersStatus, setAuthProvidersStatus] = useState('loading')
  // The server decides which email domains can sign up (Gmail and the university).
  const [allowedEmailDomains, setAllowedEmailDomains] = useState([])
  const allowedDomainsText = allowedEmailDomains.map((domain) => `@${domain}`).join(', ')
  const [emailCodesEnabled, setEmailCodesEnabled] = useState(true)
  const [googleBackendEnabled, setGoogleBackendEnabled] = useState(false)
  const [googleStatus, setGoogleStatus] = useState('idle')
  const googleClientId = getGoogleClientId()
  const googleClientConfigured = Boolean(googleClientId)
  const googleEnabled = Boolean(
    googleClientConfigured && googleBackendEnabled && typeof onGoogleSignIn === 'function',
  )
  const showsGoogle = mode !== 'reset' && !isCodeStep
  const showsEmailForm = emailCodesEnabled || mode !== 'signup' || isCodeStep
  const googleIsPreparing = googleEnabled && googleStatus !== 'ready' && googleStatus !== 'error'

  useEffect(() => {
    if (currentUser) forgetPendingCode()
  }, [currentUser])

  useEffect(() => {
    let cancelled = false

    async function prepareAuthPage() {
      await warmUpBackend()

      try {
        const providers = await fetchAuthProviders()
        if (cancelled) {
          return
        }

        setGoogleBackendEnabled(Boolean(providers.google?.backendEnabled))
        setAllowedEmailDomains(providers.allowedEmailDomains)
        setEmailCodesEnabled(providers.emailCodesEnabled)
        setAuthProvidersStatus('ready')
      } catch {
        if (!cancelled) {
          setGoogleBackendEnabled(false)
          setAuthProvidersStatus('error')
        }
      }
    }

    prepareAuthPage()

    return () => {
      cancelled = true
    }
  }, [])

  const handleGoogleCredential = useEffectEvent(async (response) => {
    if (!response?.credential || typeof onGoogleSignIn !== 'function') {
      setFeedback({ type: 'error', message: t('auth.googleUnavailable') })
      return
    }

    setIsSubmitting(true)
    setFeedback({ type: '', message: '' })
    await warmUpBackend()

    const result = await onGoogleSignIn(response.credential)
    if (!result.ok) {
      setFeedback({ type: 'error', message: result.message || t('auth.googleUnavailable') })
      setIsSubmitting(false)
      return
    }

    // The signed-in user arrives through props and redirects below.
    setIsSubmitting(false)
  })

  const googleHelperMessage = useMemo(() => {
    if (googleStatus === 'error') {
      return {
        tone: 'error',
        text: t('auth.googleUnavailable'),
      }
    }

    if (authProvidersStatus === 'loading' || googleIsPreparing) {
      return {
        tone: 'info',
        text: t('auth.googlePreparing'),
      }
    }

    if (!googleClientConfigured || !googleBackendEnabled || authProvidersStatus === 'error') {
      return {
        tone: 'info',
        text: t('auth.googleFallback'),
      }
    }

    return null
  }, [
    authProvidersStatus,
    googleBackendEnabled,
    googleClientConfigured,
    googleIsPreparing,
    googleStatus,
    t,
  ])

  useEffect(() => {
    const googleButtonNode = googleButtonRef.current

    if (!googleEnabled || !googleButtonNode) {
      return undefined
    }

    let cancelled = false

    loadGoogleIdentityScript(languageCode || 'en')
      .then((googleApi) => {
        if (cancelled || !googleApi?.accounts?.id) {
          return
        }

        googleApi.accounts.id.initialize({
          client_id: googleClientId,
          callback: (response) => {
            void handleGoogleCredential(response)
          },
          auto_select: false,
          ux_mode: 'popup',
          cancel_on_tap_outside: true,
        })

        googleButtonNode.innerHTML = ''
        googleApi.accounts.id.renderButton(googleButtonNode, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'signup' ? 'signup_with' : 'signin_with',
          width: Math.min(googleButtonNode.offsetWidth || 360, 400),
          logo_alignment: 'left',
          // Match the site language instead of the browser language.
          locale: languageCode || 'en',
        })
        setGoogleStatus('ready')
      })
      .catch(() => {
        if (!cancelled) {
          setGoogleStatus('error')
        }
      })

    return () => {
      cancelled = true
      googleButtonNode.innerHTML = ''
    }
  }, [googleClientId, googleEnabled, languageCode, mode, showsGoogle])

  function switchMode(nextMode) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (nextMode === 'signin') next.delete('mode')
        else next.set('mode', nextMode)
        return next
      },
      { replace: true },
    )
    setFeedback({ type: '', message: '' })
    tilesRef.current?.turn(24)
  }

  function normalizeEmail(value) {
    return value.trim().toLowerCase()
  }

  // Each keystroke turns a tile in the pattern beside the form.
  function updateSignInField(field, value) {
    tilesRef.current?.turn(2)
    setSignInData((current) => ({ ...current, [field]: value }))
  }

  function updateSignUpField(field, value) {
    tilesRef.current?.turn(2)
    setSignUpData((current) => ({ ...current, [field]: value }))
  }

  async function handleSignInSubmit(event) {
    event.preventDefault()
    setIsSubmitting(true)
    setFeedback({ type: '', message: '' })
    await warmUpBackend()

    try {
      const result = await onSignIn({
        ...signInData,
        email: normalizeEmail(signInData.email),
      })

      if (!result.ok) {
        setFeedback({ type: 'error', message: describeError(result.error, t) })
        setIsSubmitting(false)
        return
      }

      setIsSubmitting(false)
    } catch (error) {
      setFeedback({ type: 'error', message: error.message || t('auth.genericSignInError') })
      setIsSubmitting(false)
    }
  }

  // Runs one request while the form is locked; shows its error and returns null if it fails.
  async function submit(request) {
    setIsSubmitting(true)
    setFeedback({ type: '', message: '' })
    await warmUpBackend()

    try {
      return await request()
    } catch (error) {
      setFeedback({ type: 'error', message: describeError(error, t) })
      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  function waitForCode(sent) {
    const pending = { ...sent, mode, sentAt: Date.now() }
    rememberPendingCode(pending)
    setPendingCode(pending)
    tilesRef.current?.turn(24)
  }

  function dropPendingCode() {
    forgetPendingCode()
    setPendingCode(null)
  }

  async function handleSignUpSubmit(event) {
    event.preventDefault()

    const normalizedData = {
      ...signUpData,
      fullName: signUpData.fullName.trim(),
      email: normalizeEmail(signUpData.email),
      languageCode,
    }

    if (!normalizedData.fullName) {
      setFeedback({ type: 'error', message: t('auth.fullNameRequired') })
      return
    }

    const emailDomain = normalizedData.email.split('@')[1] || ''
    const hasAllowedEmail =
      allowedEmailDomains.length === 0 ||
      allowedEmailDomains.some((domain) => emailDomain === domain || emailDomain.endsWith(`.${domain}`))
    if (!hasAllowedEmail) {
      setFeedback({
        type: 'error',
        message: t('auth.universityEmailRequired', { domains: allowedDomainsText }),
      })
      return
    }

    if (normalizedData.password.length < 8) {
      setFeedback({ type: 'error', message: t('auth.passwordTooShort') })
      return
    }

    const sent = await submit(() => signUpUser(normalizedData))
    if (sent) waitForCode(sent)
  }

  async function handleResetSubmit(event) {
    event.preventDefault()
    const sent = await submit(() => requestPasswordReset({ email: normalizeEmail(resetEmail), languageCode }))
    if (sent) waitForCode(sent)
  }

  async function handleResendCode() {
    const sent = await submit(() =>
      mode === 'reset'
        ? requestPasswordReset({ email: pendingCode.email, languageCode })
        : resendSignUpCode(pendingCode.verificationId).catch((error) => {
            // The server no longer has this sign-up, so the form must be filled in again.
            if (error.payload?.code === 'request_expired') dropPendingCode()
            throw error
          }),
    )
    if (sent) {
      waitForCode(sent)
      setFeedback({ type: 'info', message: t('auth.codeResent') })
    }
  }

  async function handleCodeSubmit({ code, password }) {
    if (mode === 'reset' && password.length < 8) {
      setFeedback({ type: 'error', message: t('auth.passwordTooShort') })
      return
    }

    const confirm = mode === 'reset' ? onConfirmPasswordReset : onConfirmSignUp
    await submit(async () => {
      const result = await confirm({ verificationId: pendingCode.verificationId, code, password })
      if (result.ok) return result

      if (result.error.payload?.code === 'account_exists') {
        dropPendingCode()
        switchMode('signin')
      }
      throw result.error
    })
    // The signed-in user arrives through props and redirects below.
  }

  function openPasswordReset() {
    setResetEmail(signInData.email)
    switchMode('reset')
  }

  if (currentUser) {
    return <Navigate to={routeAfterAuth(currentUser.role)} replace />
  }

  const isSignUp = mode === 'signup'
  const isReset = mode === 'reset'
  const title = isCodeStep
    ? t('auth.codeTitle')
    : t(isReset ? 'auth.resetTitle' : isSignUp ? 'auth.signupTitle' : 'auth.signinTitle')
  const helper = isCodeStep
    ? t(isReset ? 'auth.codeHelperReset' : 'auth.codeHelperSignup', { email: pendingCode.email })
    : t(isReset ? 'auth.resetHelper' : isSignUp ? 'auth.signupHelper' : 'auth.signinHelper')

  return (
    <section className="auth-page">
      <PageSEO
        title={title}
        description={t('landing.seoDescription')}
        path="/auth"
        noindex
      />
      <div className="auth-wall tone-ajou">
        <TileField cols={8} rows={10} seed="ajou-tashkent" order={0.96} settle handleRef={tilesRef} />
        <p>{t('auth.wallCaption')}</p>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="auth-card__helper">{helper}</p>

          {feedback.message ? (
            <div
              className={feedback.type === 'info' ? 'auth-feedback auth-feedback--info' : 'auth-feedback'}
              role={feedback.type === 'info' ? 'status' : 'alert'}
            >
              {feedback.message}
            </div>
          ) : null}

          {showsGoogle ? (
            <div className="auth-google">
              {googleEnabled ? (
                <div
                  ref={googleButtonRef}
                  className={googleStatus === 'ready' ? 'auth-google__button' : 'auth-google__button auth-google__button--hidden'}
                />
              ) : null}
              {!googleEnabled || googleStatus !== 'ready' ? (
                <button type="button" className="auth-google__placeholder" disabled>
                  {authProvidersStatus === 'loading' || googleIsPreparing ? t('auth.googleLoading') : t('auth.googleButton')}
                </button>
              ) : null}
              <p className={googleHelperMessage?.tone === 'error' ? 'auth-google__note auth-google__note--error' : 'auth-google__note'}>
                {googleHelperMessage && authProvidersStatus !== 'loading' && !googleIsPreparing
                  ? googleHelperMessage.text
                  : t('auth.googleLead')}
              </p>
            </div>
          ) : null}

          {showsGoogle && showsEmailForm ? (
            <p className="auth-divider">
              <span>{t('auth.emailDivider')}</span>
            </p>
          ) : null}

          {!showsEmailForm ? <p className="auth-form__note">{t('auth.emailSignUpOff')}</p> : null}

          {isCodeStep ? (
            <EmailCodeForm
              key={pendingCode.sentAt}
              asksPassword={isReset}
              sentAt={pendingCode.sentAt}
              isSubmitting={isSubmitting}
              onType={() => tilesRef.current?.turn(2)}
              onSubmit={handleCodeSubmit}
              onResend={handleResendCode}
              onUseOtherEmail={() => {
                dropPendingCode()
                setFeedback({ type: '', message: '' })
              }}
            />
          ) : null}

          {isReset && !isCodeStep ? (
            <form className="auth-form" onSubmit={handleResetSubmit}>
              <label>
                <span>{t('common.email')}</span>
                <input
                  type="email"
                  autoComplete="email"
                  disabled={isSubmitting}
                  value={resetEmail}
                  onChange={(event) => {
                    tilesRef.current?.turn(2)
                    setResetEmail(event.target.value)
                  }}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                />
              </label>

              <button type="submit" className="button button--primary" disabled={isSubmitting}>
                {t(isSubmitting ? 'auth.resetSubmitting' : 'auth.resetSubmit')}
              </button>
            </form>
          ) : null}

          {isSignUp && showsEmailForm && !isCodeStep ? (
            <form className="auth-form" onSubmit={handleSignUpSubmit}>
              <label>
                <span>{t('common.fullName')}</span>
                <input
                  type="text"
                  autoComplete="name"
                  disabled={isSubmitting}
                  value={signUpData.fullName}
                  onChange={(event) => updateSignUpField('fullName', event.target.value)}
                  placeholder={t('auth.fullNamePlaceholder')}
                  required
                />
              </label>

              <label>
                <span>{t('common.email')}</span>
                <input
                  type="email"
                  autoComplete="email"
                  disabled={isSubmitting}
                  value={signUpData.email}
                  onChange={(event) => updateSignUpField('email', event.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  aria-describedby={allowedEmailDomains.length ? 'signup-email-hint' : undefined}
                  required
                />
                {allowedEmailDomains.length ? (
                  <small id="signup-email-hint">{t('auth.universityEmailHint', { domains: allowedDomainsText })}</small>
                ) : null}
              </label>

              <NewPasswordField
                label={t('common.password')}
                value={signUpData.password}
                onChange={(value) => updateSignUpField('password', value)}
                disabled={isSubmitting}
              />

              <button type="submit" className="button button--primary" disabled={isSubmitting}>
                {isSubmitting ? t('auth.signupSubmitting') : t('auth.signupSubmit')}
              </button>
            </form>
          ) : null}

          {mode === 'signin' ? (
            <form className="auth-form" onSubmit={handleSignInSubmit}>
              <label>
                <span>{t('common.email')}</span>
                <input
                  type="email"
                  autoComplete="email"
                  disabled={isSubmitting}
                  value={signInData.email}
                  onChange={(event) => updateSignInField('email', event.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                />
              </label>

              <label>
                <span>{t('common.password')}</span>
                <span className="auth-password">
                  <input
                    type={showSignInPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    disabled={isSubmitting}
                    value={signInData.password}
                    onChange={(event) => updateSignInField('password', event.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    required
                  />
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setShowSignInPassword((current) => !current)}
                    aria-label={`${t(showSignInPassword ? 'common.hide' : 'common.show')} ${t('common.password')}`}
                  >
                    {t(showSignInPassword ? 'common.hide' : 'common.show')}
                  </button>
                </span>
              </label>

              <button type="submit" className="button button--primary" disabled={isSubmitting}>
                {isSubmitting ? t('auth.signinSubmitting') : t('auth.signinSubmit')}
              </button>
              {emailCodesEnabled ? (
                <p className="auth-form__hint">
                  <button type="button" disabled={isSubmitting} onClick={openPasswordReset}>
                    {t('auth.forgotPassword')}
                  </button>
                </p>
              ) : googleEnabled ? (
                <p className="auth-form__hint">{t('auth.forgotHint')}</p>
              ) : null}
            </form>
          ) : null}

          {!isCodeStep ? (
            <p className="auth-card__footer">
              {t(isReset ? 'auth.resetFooterPrompt' : isSignUp ? 'auth.signupFooterPrompt' : 'auth.signinFooterPrompt')}{' '}
              <button type="button" disabled={isSubmitting} onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
                {t(mode === 'signin' ? 'auth.signinFooterAction' : 'auth.signupFooterAction')}
              </button>
            </p>
          ) : null}
          <Link to="/students" className="auth-card__browse">
            {t('auth.backToEvents')}
          </Link>
        </div>
      </div>
    </section>
  )
}

export default AuthPage
