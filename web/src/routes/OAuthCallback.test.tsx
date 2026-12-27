import { setHubReturn, takeHubReturn } from '../lib/sso'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import OAuthCallback from './OAuthCallback'

const navigate = vi.fn()
const loginWithToken = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => navigate }
})
vi.mock('../state/AuthContext', () => ({ useAuth: () => ({ loginWithToken }) }))

function open(hash: string) {
  window.history.replaceState(null, '', '/oauth/callback' + hash)
  render(<MemoryRouter><OAuthCallback /></MemoryRouter>)
}

describe('OAuthCallback', () => {
  it('uses a Hub return only once', async () => {
    setHubReturn(true)
    loginWithToken.mockResolvedValueOnce(undefined)
    open('#token=test')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/hub', { replace: true }))
    expect(takeHubReturn()).toBe(false)
  })

  it('keeps the Hub destination on a failed sign-in', async () => {
    setHubReturn(true)
    loginWithToken.mockRejectedValueOnce(new Error('invalid'))
    open('#token=bad')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/login?next=/hub&oauth_error=Authentication+failed', { replace: true }))
  })

  it('recognizes the Hub path with a query during SSO retry', async () => {
    loginWithToken.mockRejectedValueOnce(new Error('invalid'))
    open('#token=bad&next=%2Fhub%2F%3Ffrom%3Dguide')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/login?next=/hub&oauth_error=Authentication+failed', { replace: true }))
  })

  beforeEach(() => {
    navigate.mockReset()
    loginWithToken.mockReset()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('returns to a safe next page and remembers company SSO after the sign-in works', async () => {
    loginWithToken.mockResolvedValue(undefined)
    open('#sso=1&token=t&next=' + encodeURIComponent('/app/projects/12?tab=wiki'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/app/projects/12?tab=wiki', { replace: true }))
    expect(localStorage.getItem('taskai_sso_hint')).toBe('1')
    expect(window.location.hash).toBe('') // the token leaves the address bar
  })

  it('ignores an unsafe next', async () => {
    loginWithToken.mockResolvedValue(undefined)
    open('#sso=1&token=t&next=' + encodeURIComponent('//evil.example/x'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/app', { replace: true }))
  })

  it('does not remember company SSO when the sign-in fails', async () => {
    loginWithToken.mockRejectedValue(new Error('invalid'))
    open('#sso=1&token=bad')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/login?oauth_error=Authentication+failed', { replace: true }))
    expect(localStorage.getItem('taskai_sso_hint')).toBeNull()
  })
})
