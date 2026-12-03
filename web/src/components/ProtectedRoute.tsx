import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { canTrySilentSSO, safeNext, startSilentSSO } from '../lib/sso'

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  // Signed in to company SSO elsewhere: sign in here without a click.
  const trySilent = !loading && !user && canTrySilentSSO(location.search)

  useEffect(() => {
    if (trySilent) window.location.assign(startSilentSSO(location.pathname, location.search))
  }, [trySilent, location.pathname, location.search])

  if (loading || trySilent) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
          <p className="mt-4 text-dark-text-tertiary">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    const next = safeNext(location.pathname + location.search)
    return <Navigate to={next && next !== '/app' ? `/login?next=${encodeURIComponent(next)}` : '/login'} replace />
  }

  return <>{children}</>
}
