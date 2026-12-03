import { beforeEach, describe, expect, it } from 'vitest'
import { vi } from 'vitest'
import { canTrySilentSSO, forgetCompanySSO, rememberCompanySSO, safeNext, startSilentSSO } from './sso'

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
})
