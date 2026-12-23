import { createClientConfig } from '@/api/client-config'
import { client } from '@/api/gen/client.gen'
import {
  authenticateUserByName,
  getCurrentUser,
  getPublicSystemInfo,
  reportSessionEnded,
} from '@/api/gen/sdk.gen'
import { signOut as komgaSignOut } from '@/komga/queries'
import { clearPersistedQueries } from './query'
import {
  authorizationHeader,
  getSavedSession,
  getSession,
  normalizeServerUrl,
  setSession,
  type Session,
} from './session'

function applySession(session: Session | null) {
  setSession(session)
  client.setConfig(createClientConfig())
}

/** A failure with a message fit to show the user. */
export class AuthError extends Error {}

export interface Server {
  serverUrl: string
  serverName: string
  /** The server's own id, from its public info. */
  serverId: string
}

export async function probeServer(input: string): Promise<Server> {
  const serverUrl = normalizeServerUrl(input)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const { data, response } = await getPublicSystemInfo({
      baseUrl: serverUrl,
      signal: controller.signal,
    })
    if (data?.Id) {
      return { serverUrl, serverName: data.ServerName ?? serverUrl, serverId: data.Id }
    }
    const status = response?.status
    throw new AuthError(
      status
        ? `Server responded with ${status}`
        : controller.signal.aborted
          ? 'Timed out connecting to server'
          : 'Could not reach server (check the URL and CORS)',
    )
  } finally {
    clearTimeout(timeout)
  }
}

async function startSession(server: Server, user: Omit<Session, 'serverUrl' | 'serverName'>) {
  // Drop the previous manga session as part of a new app sign-in, too.
  await komgaSignOut()
  await clearPersistedQueries()
  applySession({ serverUrl: server.serverUrl, serverName: server.serverName, ...user })
}

export async function login(server: Server, username: string, password: string) {
  const { data, error, response } = await authenticateUserByName({
    baseUrl: server.serverUrl,
    body: { Username: username, Pw: password },
    headers: { Authorization: authorizationHeader() },
  })
  if (error || !data?.AccessToken || !data.User?.Id) {
    const status = response?.status
    throw new AuthError(
      status === 401
        ? 'Invalid username or password'
        : `Login failed (${status ?? 'network error'})`,
    )
  }
  await startSession(server, {
    userId: data.User.Id,
    userName: data.User.Name ?? username,
    accessToken: data.AccessToken,
  })
}

/** Takes up a session from a token issued elsewhere (the SSO plugin); the user is looked up. */
export async function loginWithToken(server: Server, accessToken: string) {
  const { data, response } = await getCurrentUser({
    baseUrl: server.serverUrl,
    headers: { Authorization: authorizationHeader(accessToken) },
  })
  if (!data?.Id) {
    throw new AuthError(`Login failed (${response?.status ?? 'network error'})`)
  }
  await startSession(server, { userId: data.Id, userName: data.Name ?? '', accessToken })
}

/**
 * A token the server no longer accepts ends the session; the reload then lands on sign-in through
 * `requireSession`, which brings the user back here afterwards. Quick Connect also answers 401
 * when it is turned off, so its calls don't count.
 */
client.interceptors.response.use(async (response, request) => {
  const session = getSession()
  if (
    response.status === 401 &&
    session &&
    request.headers.get('Authorization') === authorizationHeader(session.accessToken) &&
    !new URL(request.url).pathname.includes('/QuickConnect/')
  ) {
    // Another tab may have signed in again already; the reload then picks that session up.
    if (getSavedSession()?.accessToken === session.accessToken) {
      applySession(null)
      await clearPersistedQueries()
    }
    window.location.reload()
  }
  return response
})

/** Also revokes the token on the server, without waiting: signing out has to work offline. */
export async function logout() {
  const token = getSession()?.accessToken
  void reportSessionEnded({
    headers: { Authorization: authorizationHeader(token) },
    keepalive: true,
  })
  applySession(null)
  await clearPersistedQueries()
}
