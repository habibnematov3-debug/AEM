import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'

import {
  fetchAuthProviders,
  getDefaultRouteForRole,
  getGoogleClientId,
  warmUpBackend,
} from '../api/aemApi'
import PageSEO from '../components/PageSEO'
import TileField from '../components/TileField'
import { useI18n } from '../i18n/LanguageContext'
import '../styles/auth.css'

const initialSignIn = { email: '', password: '' }
const initialSignUp = { fullName: '', email: '', password: '' }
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

function estimatePasswordStrength(password) {
  let score = 0

  if (password.length >= 8) score += 1
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1

  if (score <= 1) return 'weak'
  if (score === 2) return 'good'
  return 'strong'
}

function AuthPage({ currentUser, onSignIn, onGoogleSignIn, onSignUp }) {
  const { t, languageCode } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  // After signing in, return to the page that sent the visitor here
  // (for example a shared event link). Only same-site paths are allowed.
  const redirectParam = searchParams.get('redirect') || ''
  const safeRedirect = /^\/(?!\/)/.test(redirectParam) ? redirectParam : ''
  const routeAfterAuth = (role) => safeRedirect || getDefaultRouteForRole(role)
  const googleButtonRef = useRef(null)
  const mode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin'
  const tilesRef = useRef(null)
  const [signInData, setSignInData] = useState(initialSignIn)
  const [signUpData, setSignUpData] = useState(initialSignUp)
  const [showSignInPassword, setShowSignInPassword] = useState(false)
  const [showSignUpPassword, setShowSignUpPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  const [authProvidersStatus, setAuthProvidersStatus] = useState('loading')
  // The server decides which email domains can sign up (Gmail and the university).
  const [allowedEmailDomains, setAllowedEmailDomains] = useState([])
  const allowedDomainsText = allowedEmailDomains.map((domain) => `@${domain}`).join(', ')
  const [googleBackendEnabled, setGoogleBackendEnabled] = useState(false)
  const [googleStatus, setGoogleStatus] = useState('idle')
  const googleClientId = getGoogleClientId()
  const googleClientConfigured = Boolean(googleClientId)
  const googleEnabled = Boolean(
    googleClientConfigured && googleBackendEnabled && typeof onGoogleSignIn === 'function',
  )
  const googleIsPreparing = googleEnabled && googleStatus !== 'ready' && googleStatus !== 'error'

  const passwordStrength = useMemo(
    () => estimatePasswordStrength(signUpData.password),
    [signUpData.password],
  )

  const passwordRules = useMemo(
    () => [
      {
        label: t('auth.passwordRuleLength'),
        valid: signUpData.password.length >= 8,
      },
      {
        label: t('auth.passwordRuleLetter'),
        valid: /[A-Za-z]/.test(signUpData.password),
      },
      {
        label: t('auth.passwordRuleNumber'),
        valid: /\d/.test(signUpData.password),
      },
    ],
    [signUpData.password, t],
  )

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
  }, [googleClientId, googleEnabled, languageCode, mode])

  function switchMode(nextMode) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (nextMode === 'signup') next.set('mode', 'signup')
        else next.delete('mode')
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
        setFeedback({ type: 'error', message: result.message })
        setIsSubmitting(false)
        return
      }

      setIsSubmitting(false)
    } catch (error) {
      setFeedback({ type: 'error', message: error.message || t('auth.genericSignInError') })
      setIsSubmitting(false)
    }
  }

  async function handleSignUpSubmit(event) {
    event.preventDefault()

    const normalizedData = {
      ...signUpData,
      fullName: signUpData.fullName.trim(),
      email: normalizeEmail(signUpData.email),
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

    setIsSubmitting(true)
    setFeedback({ type: '', message: '' })
    await warmUpBackend()

    const result = await onSignUp(normalizedData)
    if (!result.ok) {
      setFeedback({ type: 'error', message: result.message })
      setIsSubmitting(false)
      return
    }

    setIsSubmitting(false)
  }

  if (currentUser) {
    return <Navigate to={routeAfterAuth(currentUser.role)} replace />
  }

  const isSignUp = mode === 'signup'

  return (
    <section className="auth-page">
      <PageSEO
        title={t(isSignUp ? 'auth.signupTitle' : 'auth.signinTitle')}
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
          <h1>{t(isSignUp ? 'auth.signupTitle' : 'auth.signinTitle')}</h1>
          <p className="auth-card__helper">{t(isSignUp ? 'auth.signupHelper' : 'auth.signinHelper')}</p>

          {feedback.message ? (
            <div className="auth-feedback" role="alert">
              {feedback.message}
            </div>
          ) : null}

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

          <p className="auth-divider">
            <span>{t('auth.emailDivider')}</span>
          </p>

          {isSignUp ? (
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

              <label>
                <span>{t('common.password')}</span>
                <span className="auth-password">
                  <input
                    type={showSignUpPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    value={signUpData.password}
                    onChange={(event) => updateSignUpField('password', event.target.value)}
                    placeholder={t('auth.passwordCreatePlaceholder')}
                    aria-describedby="signup-password-rules"
                    required
                  />
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setShowSignUpPassword((current) => !current)}
                    aria-label={`${t(showSignUpPassword ? 'common.hide' : 'common.show')} ${t('common.password')}`}
                  >
                    {t(showSignUpPassword ? 'common.hide' : 'common.show')}
                  </button>
                </span>
              </label>

              <div id="signup-password-rules" className="auth-password-help">
                {signUpData.password ? (
                  <p className={`auth-strength auth-strength--${passwordStrength}`}>
                    <i aria-hidden="true" />
                    {t(`auth.passwordStrength${passwordStrength[0].toUpperCase()}${passwordStrength.slice(1)}`)}
                  </p>
                ) : null}
                <ul>
                  {passwordRules.map((rule) => (
                    <li key={rule.label} className={rule.valid ? 'is-met' : undefined}>
                      {rule.label}
                    </li>
                  ))}
                </ul>
              </div>

              <button type="submit" className="button button--primary" disabled={isSubmitting}>
                {isSubmitting ? t('auth.signupSubmitting') : t('auth.signupSubmit')}
              </button>
            </form>
          ) : (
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
              {googleEnabled ? <p className="auth-form__hint">{t('auth.forgotHint')}</p> : null}
            </form>
          )}

          <p className="auth-card__footer">
            {t(isSignUp ? 'auth.signupFooterPrompt' : 'auth.signinFooterPrompt')}{' '}
            <button type="button" disabled={isSubmitting} onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}>
              {t(isSignUp ? 'auth.signupFooterAction' : 'auth.signinFooterAction')}
            </button>
          </p>
          <Link to="/students" className="auth-card__browse">
            {t('auth.backToEvents')}
          </Link>
        </div>
      </div>
    </section>
  )
}

export default AuthPage
