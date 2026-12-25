import { infiniteQueryOptions, queryOptions, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { getPublicSystemInfo } from '@/api/gen/sdk.gen'
import { queryClient } from '@/lib/query'
import { getSession, useSession } from '@/lib/session'
import * as komga from './api'
import { clearLogin, currentAccount, pendingLogin } from './auth'

const ACCOUNT_KEY = 'manga.accounts'
class AccountMismatch extends Error {}

function boundAccounts(): { account: string; userId: string }[] {
  try {
    const saved = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? '[]')
    return (Array.isArray(saved) ? saved : []).filter(
      (binding) => typeof binding?.account === 'string' && typeof binding?.userId === 'string',
    )
  } catch {
    return []
  }
}

/** Read owns cleanup. Never trust a leftover cookie, a failed logout, or another account's callback. */
async function sessionUser(account: string | null, signal: AbortSignal) {
  if (!account || !komga.KOMGA_URL) return null
  const checkAccount = () => {
    signal.throwIfAborted()
    if (currentAccount() !== account)
      throw new Error('The app account changed. Reload to continue.')
  }
  checkAccount()
  const session = getSession()!
  // Older Watch sessions lack the server ID. Resolve it here, never during Watch sign-in.
  const serverId =
    session.serverId ??
    (
      await getPublicSystemInfo({
        baseUrl: session.serverUrl,
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      })
    ).data?.Id
  checkAccount()
  if (!serverId) throw new Error('Couldn’t identify the media server.')
  const owner = JSON.stringify([serverId, session.userId])
  const bindings = boundAccounts()
  const binding = bindings.at(-1)
  const pending = pendingLogin()
  if (
    (pending && pending.account !== account) ||
    (binding?.account !== owner && pending?.account !== account)
  ) {
    await komga.logout()
    checkAccount()
    clearLogin()
    return null
  }
  const user = await komga.me()
  checkAccount()
  if (user) {
    // The provider may still be signed in as the previous person, even after a fresh redirect.
    const linked = bindings.find((binding) => binding.account === owner)
    if (
      (linked && linked.userId !== user.id) ||
      bindings.some((binding) => binding.account !== owner && binding.userId === user.id)
    )
      throw new AccountMismatch()
    // Keep every established identity link; only the last entry denotes the active session.
    localStorage.setItem(
      ACCOUNT_KEY,
      JSON.stringify([
        ...bindings.filter((binding) => binding.account !== owner),
        { account: owner, userId: user.id },
      ]),
    )
  }
  return user
}

// Reading state belongs to the current Komga session, not the watch client's disk cache.
queryClient.setQueryDefaults(['komga'], {
  persister: undefined,
  retry: (count, error) =>
    count < 1 && !(error instanceof komga.KomgaError && error.status === 401),
})

/**
 * Everything Komga serves behind its session goes through here: a rejected session flips `me`
 * to `null`, so every screen falls back to the gate from that one query.
 */
const withSession = async <T>(call: () => Promise<T>) => {
  const session = komgaQueries.me()
  // A failed auth check belongs to the gate, not each content query's retry loop.
  const user =
    queryClient.getQueryState(session.queryKey)?.status === 'error'
      ? null
      : await queryClient.ensureQueryData(session).catch(() => null)
  if (!user || currentAccount() !== session.queryKey[2])
    throw new komga.KomgaError(401, 'Sign in to manga')
  try {
    return await call()
  } catch (err) {
    if (
      err instanceof komga.KomgaError &&
      err.status === 401 &&
      currentAccount() === session.queryKey[2]
    ) {
      setUser(null)
    }
    throw err
  }
}

/** Session changes drop everything fetched under the previous one. */
function setUser(user: komga.User | null) {
  queryClient.removeQueries({
    queryKey: ['komga'],
    predicate: (q) => q.queryKey[1] !== 'me',
  })
  queryClient.setQueryData(komgaQueries.me().queryKey, user)
}

export const komgaQueries = {
  /**
   * Scoped to the app account and never persisted. No manga request may bypass this check,
   * including route loaders that run before the visible gate mounts.
   */
  me: () => {
    const account = currentAccount()
    return queryOptions({
      queryKey: ['komga', 'me', account] as const,
      queryFn: ({ signal }) => sessionUser(account, signal),
      staleTime: Infinity,
      retry: false,
      retryOnMount: false,
      persister: undefined,
    })
  },
  series: (query = '') =>
    infiniteQueryOptions({
      queryKey: ['komga', 'series', 'list', query],
      queryFn: ({ pageParam }) => withSession(() => komga.series(pageParam, query)),
      initialPageParam: 0,
      getNextPageParam: (last) => last.nextPage,
    }),
  latestSeries: () =>
    queryOptions({
      queryKey: ['komga', 'series', 'latest'],
      queryFn: () => withSession(komga.latestSeries),
    }),
  seriesById: (id: string) =>
    queryOptions({
      queryKey: ['komga', 'series', id],
      queryFn: () => withSession(() => komga.seriesById(id)),
    }),
  books: (seriesId: string) =>
    queryOptions({
      queryKey: ['komga', 'series', seriesId, 'books'],
      queryFn: () => withSession(() => komga.books(seriesId)),
    }),
  inProgress: () =>
    queryOptions({
      queryKey: ['komga', 'books', 'in-progress'],
      queryFn: () => withSession(komga.inProgress),
    }),
  onDeck: () =>
    queryOptions({
      queryKey: ['komga', 'books', 'on-deck'],
      queryFn: () => withSession(komga.onDeck),
    }),
  book: (id: string) =>
    queryOptions({
      queryKey: ['komga', 'books', id],
      queryFn: () => withSession(() => komga.book(id)),
    }),
  pages: (bookId: string) =>
    queryOptions({
      queryKey: ['komga', 'books', bookId, 'pages'],
      queryFn: () => withSession(() => komga.pages(bookId)),
      staleTime: 60 * 60_000,
    }),
  nextBook: (bookId: string) =>
    queryOptions({
      queryKey: ['komga', 'books', bookId, 'next'],
      queryFn: () => withSession(() => komga.nextBook(bookId)),
      staleTime: 60 * 60_000,
    }),
}

export type KomgaSession =
  | { state: 'unavailable' | 'signedOut' | 'accountMismatch' }
  | { state: 'signedIn'; user: komga.User }

/** Whether Komga is set up and this browser holds a session for it; `undefined` while probing. */
export function useKomga(): KomgaSession | undefined {
  useSession()
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === null || event.key === 'jf.session' || event.key === ACCOUNT_KEY) {
        queryClient.clear()
        location.reload()
      }
    }
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [])
  const me = useQuery({ ...komgaQueries.me(), enabled: komga.KOMGA_URL !== null })
  if (me.error instanceof AccountMismatch) return { state: 'accountMismatch' }
  if (!komga.KOMGA_URL || me.isError) return { state: 'unavailable' }
  if (me.isPending) return undefined
  return me.data ? { state: 'signedIn', user: me.data } : { state: 'signedOut' }
}

/** Reading moves bookmarks, so the lists built from them are stale once the reader closes. */
export function invalidateProgress() {
  return queryClient.invalidateQueries({
    queryKey: ['komga'],
    predicate: (q) => q.queryKey[1] !== 'me',
    refetchType: 'none',
  })
}
