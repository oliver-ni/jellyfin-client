import { getSavedSession, getSession } from '@/lib/session'

/** The deployment's Komga login entry point, which returns here at /read/auth. */
export const LOGIN_URL = import.meta.env.VITE_KOMGA_LOGIN_URL || null

const PENDING_KEY = 'manga.login'
const CALLBACK = '/read/auth'

/** Public account identity only; never copy an access token into manga state. */
export function currentAccount(): string | null {
  const session = getSession()
  if (!session || session.accessToken !== getSavedSession()?.accessToken) return null
  // Jellyfin's user ID survives signing in through another URL for the same server.
  return session.userId
}

export function pendingLogin(): { path: string; account: string } | null {
  try {
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null')
    return typeof pending?.path === 'string' && typeof pending?.account === 'string'
      ? pending
      : null
  } catch {
    return null
  }
}

export const hasPendingLogin = () => pendingLogin() !== null

/** Keep the destination in this tab, never in a redirect URL sent to another server. */
export function startLogin() {
  if (!LOGIN_URL) throw new Error('Manga sign-in is not configured.')
  const account = currentAccount()
  if (!account) throw new Error('The app account changed. Reload to continue.')
  const pending = pendingLogin()
  const path =
    location.pathname !== CALLBACK
      ? location.pathname + location.search + location.hash
      : pending?.account === account
        ? pending.path
        : '/read'
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ path, account }))
  location.assign(LOGIN_URL)
}

export function clearLogin() {
  sessionStorage.removeItem(PENDING_KEY)
}

export function finishLogin(): string {
  const pending = pendingLogin()
  const path = pending?.account === currentAccount() ? pending?.path : null
  clearLogin()
  // Only resume manga routes on this origin, and never redirect back into the callback.
  if (path && /^\/(?:read(?:[/?#]|$)|reader\/)/.test(path)) {
    const target = new URL(path, location.origin)
    if (target.origin === location.origin && target.pathname !== CALLBACK) return path
  }
  return '/read'
}
