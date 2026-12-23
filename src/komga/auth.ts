/** The deployment's Komga login entry point, which returns here at /read/auth. */
export const LOGIN_URL = import.meta.env.VITE_KOMGA_LOGIN_URL || null

const PENDING_KEY = 'manga.login'
const CALLBACK = '/read/auth'

export const hasPendingLogin = () => sessionStorage.getItem(PENDING_KEY) !== null

/** Keep the destination in this tab, never in a redirect URL sent to another server. */
export function startLogin() {
  if (!LOGIN_URL) throw new Error('Manga sign-in is not configured.')
  if (location.pathname !== CALLBACK) {
    sessionStorage.setItem(PENDING_KEY, location.pathname + location.search + location.hash)
  } else if (!hasPendingLogin()) {
    sessionStorage.setItem(PENDING_KEY, '/read')
  }
  location.assign(LOGIN_URL)
}

export function clearLogin() {
  sessionStorage.removeItem(PENDING_KEY)
}

export function finishLogin(): string {
  const path = sessionStorage.getItem(PENDING_KEY)
  clearLogin()
  // Only resume manga routes on this origin, and never redirect back into the callback.
  if (path && /^\/(?:read(?:[/?#]|$)|reader\/)/.test(path)) {
    const target = new URL(path, location.origin)
    if (target.origin === location.origin && target.pathname !== CALLBACK) return path
  }
  return '/read'
}
