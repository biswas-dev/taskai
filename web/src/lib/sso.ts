// Company SSO in the browser: a hint that this browser signed in through
// company SSO, and at most one silent SSO attempt per tab, so people outside
// the company never pass through the company identity provider.

const HINT = 'taskai_sso_hint'
const TRIED = 'taskai_sso_silent_tried'

function read(storage: Storage | undefined, key: string): string | null {
  try {
    return storage ? storage.getItem(key) : null
  } catch {
    return null
  }
}

function write(storage: Storage | undefined, key: string, value: string | null): boolean {
  try {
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
  return write(globalThis.sessionStorage, probe, '1') && write(globalThis.sessionStorage, probe, null)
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
  write(globalThis.localStorage, HINT, '1')
  write(globalThis.sessionStorage, TRIED, null)
}

/**
 * canTrySilentSSO reports, without side effects, whether this page should try
 * silent SSO: only in a browser that used company SSO before, or when a Hub
 * link asks for it with ?sso=1, and once per tab.
 */
export function canTrySilentSSO(search: string): boolean {
  const asked = new URLSearchParams(search).get('sso') === '1'
  if (!asked && read(globalThis.localStorage, HINT) !== '1') return false
  return tabGuardWorks() && read(globalThis.sessionStorage, TRIED) !== '1'
}

/** forgetCompanySSO runs on sign-out, so silent SSO does not sign the user straight back in. */
export function forgetCompanySSO() {
  write(globalThis.localStorage, HINT, null)
  write(globalThis.sessionStorage, TRIED, '1')
}

/** startSilentSSO records the try for this tab and returns the SSO URL. */
export function startSilentSSO(path: string, search: string): string {
  write(globalThis.sessionStorage, TRIED, '1')
  const next = safeNext(path + search) || '/app'
  return '/api/auth/sso?silent=1&next=' + encodeURIComponent(next)
}
