import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ProtectedRoute from './ProtectedRoute'

// Mock useAuth from AuthContext
const mockUseAuth = vi.fn()
vi.mock('../state/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

// Mock Navigate from react-router-dom
const mockLocation = { pathname: '/app', search: '' }
vi.mock('react-router-dom', () => ({
  Navigate: ({ to, replace }: { to: string; replace?: boolean }) => (
    <div data-testid="navigate" data-to={to} data-replace={String(replace)} />
  ),
  useLocation: () => mockLocation,
}))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  mockLocation.pathname = '/app'
  mockLocation.search = ''
})

describe('ProtectedRoute', () => {
  it('shows loading spinner when loading is true', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: true })

    render(
      <ProtectedRoute>
        <div>Protected Content</div>
      </ProtectedRoute>
    )

    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument()
  })

  it('redirects to /login when there is no user', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false })

    render(
      <ProtectedRoute>
        <div>Protected Content</div>
      </ProtectedRoute>
    )

    const navigate = screen.getByTestId('navigate')
    expect(navigate).toBeInTheDocument()
    expect(navigate).toHaveAttribute('data-to', '/login')
    expect(navigate).toHaveAttribute('data-replace', 'true')
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument()
  })

  it('renders children when user exists', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 1, name: 'Test User', email: 'test@example.com' },
      loading: false,
    })

    render(
      <ProtectedRoute>
        <div>Protected Content</div>
      </ProtectedRoute>
    )

    expect(screen.getByText('Protected Content')).toBeInTheDocument()
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
  })

  it('keeps a deep page as next when it sends the user to /login', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false })
    mockLocation.pathname = '/app/projects/12'
    mockLocation.search = '?tab=wiki'
    render(<ProtectedRoute><div>Protected Content</div></ProtectedRoute>)
    expect(screen.getByTestId('navigate').getAttribute('data-to')).toBe('/login?next=' + encodeURIComponent('/app/projects/12?tab=wiki'))
  })

  it('signs a company SSO browser in silently, once per tab', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false })
    localStorage.setItem('taskai_sso_hint', '1')
    const assign = vi.fn()
    const original = window.location
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, assign } })
    try {
      render(<ProtectedRoute><div>Protected Content</div></ProtectedRoute>)
      expect(screen.getByText('Loading...')).toBeInTheDocument()
      expect(assign).toHaveBeenCalledTimes(1)
      expect(assign).toHaveBeenCalledWith('/api/auth/sso?silent=1&next=' + encodeURIComponent('/app'))
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original })
    }
  })
})
