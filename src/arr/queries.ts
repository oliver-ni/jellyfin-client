import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'
import { radarr, refreshDownloads, seriesFor, sonarr, type App, type QueueItem } from './api'
import { showSources } from './sources'
import {
  byProgress,
  movieDownloads,
  movieStanding,
  settled,
  showDownloads,
  showStanding,
  type Download,
  type Standing,
} from './state'
import { absoluteNumbers, isContinuousAnime } from '@/lib/episode-numbering'
import { requestReasonsQuery } from '@/lib/request-reasons'
import type { MediaType, Requested } from '@/seerr/api'
import { useSeerr } from '@/seerr/queries'

const downloading = (queue?: QueueItem[]) => !!queue?.some((d) => d.sizeleft > 0)

// Kept fresh while on screen, and quicker while there is progress to show.
const queueQuery = (app: App, read: () => Promise<QueueItem[]>) =>
  queryOptions({
    queryKey: [app, 'queue'],
    queryFn: async ({ client, queryKey }) => {
      if (downloading(client.getQueryData<QueueItem[]>(queryKey))) await refreshDownloads(app)
      return read()
    },
    staleTime: 15_000,
    refetchInterval: ({ state: { data } }) => (downloading(data) ? 3_000 : 15_000),
  })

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
  sources: (seriesId: number) =>
    queryOptions({
      queryKey: ['sonarr', 'sources', seriesId],
      queryFn: async () => {
        const [episodes, imports] = await Promise.all([
          sonarr.episodesWithFiles(seriesId),
          sonarr.imports(seriesId),
        ])
        return showSources(episodes, imports)
      },
      staleTime: 60_000,
    }),
  sonarrQueue: () => queueQuery('sonarr', sonarr.queue),
  movies: () =>
    queryOptions({
      queryKey: ['radarr', 'movies'],
      queryFn: radarr.movies,
      staleTime: 60_000,
      retry: false,
    }),
  radarrQueue: () => queueQuery('radarr', radarr.queue),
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
 * Where titles stand: a film, a show or some `seasons` of it, given whether Jellyfin has them.
 * `undefined` without a Seerr session or until Sonarr and Radarr have answered for all `titles`.
 */
export function useStandings(titles: Requested[]) {
  const on = useSeerr()?.state === 'signedIn'
  const lists = (type: MediaType) => on && titles.some((t) => t.type === type)
  const series = useQuery({ ...arrQueries.series(), enabled: lists('tv') })
  const movies = useQuery({ ...arrQueries.movies(), enabled: lists('movie') })
  const showOf = (t: Requested) => (t.type === 'tv' ? seriesFor(series.data, t) : undefined)
  const movieOf = (t: Requested) =>
    t.type === 'movie' ? movies.data?.find((m) => m.tmdbId === t.tmdbId) : undefined
  const shows = on ? titles.flatMap((t) => showOf(t) ?? []) : []
  const episodes = useQueries({ queries: shows.map((s) => arrQueries.episodes(s.id)) })
  const sonarrQueue = useQuery({ ...arrQueries.sonarrQueue(), enabled: shows.length > 0 })
  const radarrQueue = useQuery({ ...arrQueries.radarrQueue(), enabled: on && titles.some(movieOf) })
  const searches = useQuery({ ...requestReasonsQuery(), enabled: on }).data ?? []
  const answers = [series, movies, sonarrQueue, radarrQueue, ...episodes]
  if (!on || answers.some((q) => q.isEnabled && q.isPending)) return undefined
  return (title: Requested, inLibrary: boolean, seasons: number[] = []): Standing => {
    const show = showOf(title)
    const movie = movieOf(title)
    const known = show
      ? showStanding(
          show,
          episodes[shows.indexOf(show)]?.data ?? [],
          sonarrQueue.data ?? [],
          searches,
          seasons,
        )
      : movie && movieStanding(movie, radarrQueue.data ?? [], searches)
    const asked = title.requests.filter(
      (r) => !seasons.length || r.seasons.some((n) => seasons.includes(n)),
    )
    return settled(
      known,
      inLibrary,
      asked.map((r) => r.status),
    )
  }
}

/** Everything Sonarr and Radarr are downloading, or only one show's; empty without a Seerr session. */
export function useDownloads(show?: { tvdbId?: number; tmdbId: number }): Download[] {
  const on = useSeerr()?.state === 'signedIn'
  const sonarrQueue = useQuery({ ...arrQueries.sonarrQueue(), enabled: on })
  const radarrQueue = useQuery({ ...arrQueries.radarrQueue(), enabled: on && !show })
  const tv = (on && sonarrQueue.data) || []
  const films = (on && !show && radarrQueue.data) || []
  // A title added since the lists were read is in the queue before it is in them.
  const series = useQuery({
    ...arrQueries.series(),
    enabled: tv.length > 0,
    refetchInterval: ({ state: { data } }) =>
      data && tv.some((q) => q.seriesId && !data.some((s) => s.id === q.seriesId)) && 15_000,
  })
  const movies = useQuery({
    ...arrQueries.movies(),
    enabled: films.length > 0,
    refetchInterval: ({ state: { data } }) =>
      data && films.some((q) => q.movieId && !data.some((m) => m.id === q.movieId)) && 15_000,
  })
  const only = show && seriesFor(series.data, show)
  const shows = (series.data ?? []).filter(
    (s) => (!show || s === only) && tv.some((q) => q.seriesId === s.id),
  )
  const episodes = useQueries({ queries: shows.map((s) => arrQueries.episodes(s.id)) })
  return [
    ...shows.flatMap((s, i) => {
      const all = episodes[i]?.data
      return all ? showDownloads(s, all, tv) : []
    }),
    ...movieDownloads(movies.data ?? [], films),
  ].sort(byProgress)
}
