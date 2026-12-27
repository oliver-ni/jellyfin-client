import { queryOptions, useQuery } from '@tanstack/react-query'
import { radarr, seriesFor, sonarr, type Episode, type Series } from './api'
import { movieStanding, showStanding, tracked, untrackedStanding, type Standing } from './state'
import { requestReasonsQuery } from '@/lib/request-reasons'
import type { MovieDetails, TvDetails } from '@/seerr/api'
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

/**
 * Where a title stands, for a film or for some `seasons` of a show, given whether Jellyfin has
 * them. `undefined` without a Seerr session or until Sonarr or Radarr has answered.
 */
export function useStanding(
  title: MovieDetails | TvDetails | null | undefined,
): ((inLibrary: boolean, seasons?: number[]) => Standing) | undefined {
  const on = useSeerr()?.state === 'signedIn' && !!title
  const tv = on && title.type === 'tv'
  const series = useQuery({ ...arrQueries.series(), enabled: tv })
  const movies = useQuery({ ...arrQueries.movies(), enabled: on && !tv })
  const show = tv ? seriesFor(series.data, title) : undefined
  const movie = on && !tv ? movies.data?.find((m) => m.tmdbId === title.tmdbId) : undefined
  const episodes = useQuery({ ...arrQueries.episodes(show?.id ?? 0), enabled: !!show })
  const sonarrQueue = useQuery({ ...arrQueries.sonarrQueue(), enabled: !!show })
  const radarrQueue = useQuery({ ...arrQueries.radarrQueue(), enabled: !!movie })
  const searches = useQuery({ ...requestReasonsQuery(), enabled: !!show || !!movie }).data ?? []
  if (!on || (tv ? series : movies).isPending) return undefined
  if (show && !(episodes.data && sonarrQueue.data)) return undefined
  if (movie && !radarrQueue.data) return undefined
  return (inLibrary, seasons) => {
    const known = show
      ? showStanding(show, episodes.data ?? [], sonarrQueue.data ?? [], searches, seasons)
      : movie && movieStanding(movie, radarrQueue.data ?? [], searches)
    if (known && tracked(known)) return known
    const asked = title.requests.filter(
      (r) => !seasons || r.seasons.some((n) => seasons.includes(n)),
    )
    return untrackedStanding(
      inLibrary,
      asked.map((r) => r.status),
    )
  }
}
