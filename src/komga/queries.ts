import { infiniteQueryOptions, queryOptions, useQuery } from '@tanstack/react-query'
import { queryClient } from '@/lib/query'
import * as komga from './api'
import { clearLogin } from './auth'

// Reading state belongs to the current Komga session, not the watch client's disk cache.
queryClient.setQueryDefaults(['komga'], { persister: undefined })

/**
 * Everything Komga serves behind its session goes through here: a rejected session flips `me`
 * to `null`, so every screen falls back to the gate from that one query.
 */
const withSession = <T>(call: () => Promise<T>) =>
  call().catch((err: unknown) => {
    if (err instanceof komga.KomgaError && err.status === 401) {
      setUser(null)
    }
    throw err
  })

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
   * Asked once per page load and never persisted: sign-in and sign-out set it directly, which the
   * persister doesn't see, so a stored answer would outlive the session it described.
   */
  me: () =>
    queryOptions({
      queryKey: ['komga', 'me'],
      queryFn: komga.me,
      staleTime: Infinity,
      retry: false,
      persister: undefined,
    }),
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
  | { state: 'unavailable' | 'signedOut' }
  | { state: 'signedIn'; user: komga.User }

/** Whether Komga is set up and this browser holds a session for it; `undefined` while probing. */
export function useKomga(): KomgaSession | undefined {
  const me = useQuery({ ...komgaQueries.me(), enabled: komga.KOMGA_URL !== null })
  if (!komga.KOMGA_URL || me.isError) return { state: 'unavailable' }
  if (me.isPending) return undefined
  return me.data ? { state: 'signedIn', user: me.data } : { state: 'signedOut' }
}

export async function signOut() {
  clearLogin()
  await komga.logout()
  setUser(null)
}

/** Reading moves bookmarks, so the lists built from them are stale once the reader closes. */
export function invalidateProgress() {
  return queryClient.invalidateQueries({
    queryKey: ['komga'],
    predicate: (q) => q.queryKey[1] !== 'me',
    refetchType: 'none',
  })
}
