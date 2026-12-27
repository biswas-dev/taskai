import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { rememberCompanySSO, isHubPath, safeNext, takeHubReturn } from '../lib/sso'

/**
 * Handles the OAuth success redirect from the backend.
 *
 * The backend redirects here with ?token=<JWT> on success, or the frontend
 * redirects here from an error with ?error=<msg>&code=<code>.
 *
 * Mounted at: /oauth/callback
 */
export default function OAuthCallback() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { loginWithToken } = useAuth()
  const processed = useRef(false)

  useEffect(() => {
    // Guard against StrictMode double-invocation
    if (processed.current) return
    processed.current = true

    // Company SSO sends the token in the fragment so it never reaches server logs.
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const token = fragment.get('token') || searchParams.get('token')
    const hub = takeHubReturn()
    const next = safeNext(fragment.get('next')) || (hub ? '/hub' : '/app')
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
    const retry = isHubPath(next) ? '/login?next=/hub&oauth_error=' : '/login?oauth_error='
    const errorMsg = searchParams.get('error')

    if (token) {
      loginWithToken(token)
        .then(() => {
          if (fragment.get('sso') === '1') rememberCompanySSO() // only after a sign-in that worked
          navigate(next, { replace: true })
        })
        .catch(() => navigate(retry + 'Authentication+failed', { replace: true }))
      return
    }

    if (errorMsg) {
      navigate(retry + encodeURIComponent(errorMsg), { replace: true })
      return
    }

    // No token and no error — something went wrong
    navigate(retry + 'Unexpected+OAuth+response', { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-dark-bg-base to-dark-bg-primary">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-400" />
        <p className="text-sm text-dark-text-tertiary">Signing you in…</p>
      </div>
    </div>
  )
}
