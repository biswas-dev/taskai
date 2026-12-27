// Company SSO in the browser: a hint that this browser signed in through
// company SSO, and at most one silent SSO attempt per tab, so people outside
// the company never pass through the company identity provider.

const HINT = 'taskai_sso_hint'
const TRIED = 'taskai_sso_silent_tried'

type Area = 'localStorage' | 'sessionStorage'

// The storage getter itself can throw (SecurityError), so it is read inside try.
function read(area: Area, key: string): string | null {
  try {
    return globalThis[area]?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(area: Area, key: string, value: string | null): boolean {
  try {
    const storage = globalThis[area]
    if (!storage) return false
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

/** The per-tab guard needs session storage; without it, silent SSO never runs. */
function tabGuardWorks(): boolean {
  const probe = TRIED + '_probe'
  return write('sessionStorage', probe, '1') && write('sessionStorage', probe, null)
}

/** safeNext keeps only an in-app path, so a return can never leave TaskAI. */
export function safeNext(raw: string | null | undefined): string | null {
  // Control characters (tab included) are stripped by browsers, so "/\t/x" would become "//x".
  // eslint-disable-next-line no-control-regex
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(raw) || raw.length > 1024) return null
  if (raw.startsWith('/api/') || raw.startsWith('/oauth/')) return null
  try {
    const origin = globalThis.location?.origin ?? 'https://taskai.invalid'
    if (new URL(raw, origin).origin !== origin) return null
  } catch {
    return null
  }
  return raw
}

/** rememberCompanySSO records a successful SSO sign-in in this browser. */
export function rememberCompanySSO() {
  write('localStorage', HINT, '1')
  write('sessionStorage', TRIED, null)
}

/**
 * canTrySilentSSO reports, without side effects, whether this page should try
 * silent SSO: only in a browser that used company SSO before, or when a Hub
 * link asks for it with ?sso=1, and once per tab.
 */
export function canTrySilentSSO(search: string): boolean {
  const asked = new URLSearchParams(search).get('sso') === '1'
  if (!asked && read('localStorage', HINT) !== '1') return false
  return tabGuardWorks() && read('sessionStorage', TRIED) !== '1'
}

/** forgetCompanySSO runs on sign-out, so silent SSO does not sign the user straight back in. */
export function forgetCompanySSO() {
  write('localStorage', HINT, null)
  write('sessionStorage', TRIED, '1')
}

/** startSilentSSO records the try for this tab and returns the SSO URL. */
export function startSilentSSO(path: string, search: string): string {
  write('sessionStorage', TRIED, '1')
  // The flow cookie must be set on the callback host.
  if (window.location.hostname === 'hub.taskai.cc') return 'https://taskai.cc/hub?sso=1'
  const next = safeNext(path + search) || '/app'
  setHubReturn(isHubPath(next))
  return '/api/auth/sso?silent=1&next=' + encodeURIComponent(next)
}

// Provider callbacks return to TaskAI. Keep only a fixed destination in this tab.
export function setHubReturn(hub: boolean) {
  write('sessionStorage', 'taskai_hub_return', hub ? '1' : null)
}

export function hasHubReturn() {
  return read('sessionStorage', 'taskai_hub_return') === '1'
}

export function takeHubReturn() {
  const hub = hasHubReturn()
  setHubReturn(false)
  return hub
}

export function isHubPath(path: string | null) {
  return !!path && /^\/hub\/?(?:[?#]|$)/.test(path)
}
