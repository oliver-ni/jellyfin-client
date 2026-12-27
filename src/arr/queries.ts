import { queryOptions, useQuery } from '@tanstack/react-query'
import { radarr, seriesFor, sonarr } from './api'
import { movieStanding, settled, showStanding, type Standing } from './state'
import { absoluteNumbers, isContinuousAnime } from '@/lib/episode-numbering'
import { requestReasonsQuery } from '@/lib/request-reasons'
import type { Asked, Title } from '@/seerr/api'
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
 * Each episode's number across seasons, by TVDB id, for a show counted that way; `null` for any
 * other, and without a Sonarr, a Seerr session (the proxy only answers signed-in users) or an
 * answer yet.
 */
export function useAbsoluteNumbers(tvdbId: number): Map<string, number> | null {
  const on = useSeerr()?.state === 'signedIn' && isContinuousAnime(tvdbId)
  const all = useQuery({ ...arrQueries.series(), enabled: on })
  const series = on ? all.data?.find((s) => s.tvdbId === tvdbId) : undefined
  const episodes = useQuery({ ...arrQueries.episodes(series?.id ?? 0), enabled: !!series })
  return series && episodes.data ? absoluteNumbers({ series, episodes: episodes.data }) : null
}

/**
 * Where a title stands, for a film or for some `seasons` of a show, given whether Jellyfin has
 * them. `undefined` without a Seerr session or until Sonarr or Radarr has answered.
 */
export function useStanding(
  title: (Title & Asked) | null | undefined,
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
    const asked = title.requests.filter(
      (r) => !seasons || r.seasons.some((n) => seasons.includes(n)),
    )
    return settled(
      known || undefined,
      inLibrary,
      asked.map((r) => r.status),
    )
  }
}
