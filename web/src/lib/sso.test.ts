import { beforeEach, describe, expect, it } from 'vitest'
import { vi } from 'vitest'
import { canTrySilentSSO, forgetCompanySSO, rememberCompanySSO, safeNext, startSilentSSO, takeHubReturn } from './sso'

describe('company SSO helpers', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('keeps only in-app return paths', () => {
    expect(safeNext('/app/projects/12?tab=wiki')).toBe('/app/projects/12?tab=wiki')
    for (const bad of ['', '//evil.example', 'https://evil.example', '/api/auth/sso', '/oauth/callback', '/\\evil', 'app', '/\t/evil.example', '/\n/evil.example', '/%09/x'.replace('%09', '\t')]) {
      expect(safeNext(bad)).toBeNull()
    }
  })

  it('does not send people outside the company through SSO', () => {
    expect(canTrySilentSSO('')).toBe(false)
  })

  it('tries silent SSO once per tab after a company sign-in', () => {
    rememberCompanySSO()
    expect(canTrySilentSSO('?tab=wiki')).toBe(true)
    expect(canTrySilentSSO('?tab=wiki')).toBe(true) // checking has no side effect
    expect(startSilentSSO('/app/projects/12', '?tab=wiki')).toBe('/api/auth/sso?silent=1&next=' + encodeURIComponent('/app/projects/12?tab=wiki'))
    expect(canTrySilentSSO('')).toBe(false)
    rememberCompanySSO()
    expect(canTrySilentSSO('')).toBe(true)
  })

  it('starts Hub SSO on the callback host without forwarding query data', () => {
    vi.stubGlobal('location', { hostname: 'hub.taskai.cc' })
    try {
      expect(startSilentSSO('/', '?sso=1&x=test')).toBe('https://taskai.cc/hub?sso=1')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps the Hub destination if silent company sign-in fails', () => {
    startSilentSSO('/hub', '?sso=1')
    expect(takeHubReturn()).toBe(true)
    startSilentSSO('/app', '?sso=1')
    expect(takeHubReturn()).toBe(false)
  })

  it('tries when a Hub link asks with ?sso=1', () => {
    expect(canTrySilentSSO('?sso=1')).toBe(true)
  })

  it('stops silent SSO after sign-out', () => {
    rememberCompanySSO()
    forgetCompanySSO()
    expect(canTrySilentSSO('')).toBe(false)
  })

  it('never tries without a working per-tab guard', () => {
    rememberCompanySSO()
    const spy = vi.spyOn(sessionStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    try {
      expect(canTrySilentSSO('?sso=1')).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })

  it('keeps working when the browser blocks storage entirely', () => {
    for (const area of ['localStorage', 'sessionStorage'] as const) {
      const original = Object.getOwnPropertyDescriptor(window, area)!
      Object.defineProperty(window, area, { configurable: true, get: () => { throw new DOMException('blocked', 'SecurityError') } })
      try {
        // Without session storage there is no per-tab guard, so no silent attempt.
        expect(canTrySilentSSO('?sso=1')).toBe(area === 'localStorage')
        expect(() => rememberCompanySSO()).not.toThrow()
        expect(() => forgetCompanySSO()).not.toThrow()
      } finally {
        Object.defineProperty(window, area, original)
      }
    }
  })
})
