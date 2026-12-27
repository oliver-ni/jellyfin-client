import { queryOptions, useQuery } from '@tanstack/react-query'
import { radarr, sonarr, type Episode, type Series } from './api'
import { holdup, type Holdup } from './holdup'
import { requestReasonsQuery } from '@/lib/request-reasons'
import { useSeerr } from '@/seerr/queries'

// The lists double as the check for whether the app is there at all, so they are not retried.
export const arrQueries = {
  series: () =>
    queryOptions({
      queryKey: ['sonarr', 'series'],
      queryFn: sonarr.series,
      staleTime: 60_000,
      retry: false,
    }),
  episodes: (seriesId: number) =>
    queryOptions({
      queryKey: ['sonarr', 'episodes', seriesId],
      queryFn: () => sonarr.episodes(seriesId),
      staleTime: 60_000,
    }),
  // Kept fresh while on screen so download progress moves.
  sonarrQueue: () =>
    queryOptions({
      queryKey: ['sonarr', 'queue'],
      queryFn: sonarr.queue,
      staleTime: 15_000,
      refetchInterval: 15_000,
    }),
  movies: () =>
    queryOptions({
      queryKey: ['radarr', 'movies'],
      queryFn: radarr.movies,
      staleTime: 60_000,
      retry: false,
    }),
  radarrQueue: () =>
    queryOptions({
      queryKey: ['radarr', 'queue'],
      queryFn: radarr.queue,
      staleTime: 15_000,
      refetchInterval: 15_000,
    }),
}

/**
 * Sonarr's series matching `by` with its episodes, or `undefined` without a Sonarr, a Seerr
 * session (the proxy only answers signed-in users), a match or an answer yet.
 */
export function useSonarrSeries(
  by: Partial<Pick<Series, 'id' | 'tvdbId'>> | null,
): { series: Series; episodes: Episode[] } | undefined {
  const signedIn = useSeerr()?.state === 'signedIn'
  const all = useQuery({ ...arrQueries.series(), enabled: signedIn && by !== null })
  const series = by
    ? all.data?.find((s) => (by.id ? s.id === by.id : by.tvdbId ? s.tvdbId === by.tvdbId : false))
    : undefined
  const episodes = useQuery({
    ...arrQueries.episodes(series?.id ?? 0),
    enabled: signedIn && series !== undefined,
  })
  return signedIn && series && episodes.data ? { series, episodes: episodes.data } : undefined
}

/** Why Sonarr isn't downloading a show's `seasons`, or `null` when it can't be asked. */
export function useHoldup(sonarrId: number | null, seasons: number[]): Holdup | null {
  const show = useSonarrSeries(sonarrId === null ? null : { id: sonarrId })
  const queue = useQuery({ ...arrQueries.sonarrQueue(), enabled: show !== undefined })
  const reasons = useQuery({ ...requestReasonsQuery(), enabled: show !== undefined })
  if (!show || !queue.data) return null
  return holdup(seasons, show.series, show.episodes, queue.data, null, reasons.data)
}
