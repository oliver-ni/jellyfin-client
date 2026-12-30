import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'
import {
  radarr,
  refreshDownloads,
  seriesFor,
  sonarr,
  type App,
  type QueueItem,
  type Series,
} from './api'
import { showSources } from './sources'
import {
  askedAt,
  byProgress,
  movieDownloads,
  movieStanding,
  settled,
  showDownloads,
  showStanding,
  stuck,
  unsearched,
  type Download,
  type Standing,
} from './state'
import { absoluteNumbers, isContinuousAnime } from '@/lib/episode-numbering'
import { requestReasonsQuery } from '@/lib/request-reasons'
import type { MediaType, Requested } from '@/seerr/api'
import { useSeerr } from '@/seerr/queries'

const downloading = (queue?: QueueItem[]) => !!queue?.some((d) => d.sizeleft > 0)

// Kept fresh while on screen, and quicker while there is progress to show or a download is `due`.
const queueQuery = (app: App, read: () => Promise<QueueItem[]>, due = false) =>
  queryOptions({
    queryKey: [app, 'queue'],
    queryFn: async ({ client, queryKey }) => {
      const before = client.getQueryData<QueueItem[]>(queryKey)
      if (downloading(before)) await refreshDownloads(app)
      const queue = await read()
      // What has left the queue is on disk, so the lists say so before the download goes.
      if (before?.some((d) => !queue.some((q) => q.id === d.id))) {
        await client.invalidateQueries({
          predicate: (q) => q.queryKey[0] === app && q.queryKey[1] !== 'queue',
        })
      }
      return queue
    },
    staleTime: 15_000,
    refetchInterval: ({ state: { data } }) =>
      due || data?.some((d) => !stuck(d)) ? 3_000 : 15_000,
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
  sonarrQueue: (due?: boolean) => queueQuery('sonarr', sonarr.queue, due),
  movies: () =>
    queryOptions({
      queryKey: ['radarr', 'movies'],
      queryFn: radarr.movies,
      staleTime: 60_000,
      retry: false,
    }),
  radarrQueue: (due?: boolean) => queueQuery('radarr', radarr.queue, due),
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
  // Those just asked for, whose rows and searches are seconds away.
  const due = titles.flatMap((t) => {
    const at = askedAt(t.requests)
    return at === undefined ? [] : [{ t, at }]
  })
  const series = useQuery({
    ...arrQueries.series(),
    enabled: lists('tv'),
    refetchInterval: ({ state: { data } }) =>
      due.some(({ t }) => t.type === 'tv' && !seriesFor(data, t)) && 3_000,
  })
  const movies = useQuery({
    ...arrQueries.movies(),
    enabled: lists('movie'),
    refetchInterval: ({ state: { data } }) =>
      due.some(({ t, at }) => {
        const movie = data?.find((m) => m.tmdbId === t.tmdbId)
        return (
          t.type === 'movie' && (!movie || (!movie.hasFile && unsearched(movie.lastSearchTime, at)))
        )
      }) && 3_000,
  })
  const showOf = (t: Requested) => (t.type === 'tv' ? seriesFor(series.data, t) : undefined)
  const movieOf = (t: Requested) =>
    t.type === 'movie' ? movies.data?.find((m) => m.tmdbId === t.tmdbId) : undefined
  const shows = on ? titles.flatMap((t) => showOf(t) ?? []) : []
  const dueOf = (s: Series) => due.find(({ t }) => showOf(t) === s)
  const sonarrQueue = useQuery({
    ...arrQueries.sonarrQueue(due.some(({ t }) => t.type === 'tv')),
    enabled: lists('tv'),
  })
  const radarrQueue = useQuery({
    ...arrQueries.radarrQueue(due.some(({ t }) => t.type === 'movie')),
    enabled: lists('movie'),
  })
  const episodes = useQueries({
    queries: shows.map((s) => ({
      ...arrQueries.episodes(s.id),
      refetchInterval: () => {
        if (dueOf(s)) return 3_000
        // A pack's episodes can land one by one while the rest downloads.
        return sonarrQueue.data?.some((q) => q.seriesId === s.id) ? 15_000 : false
      },
    })),
  })
  const searches = useQuery({ ...requestReasonsQuery(), enabled: on }).data ?? []
  // A show that was only just added stands as requested until its episodes are read.
  const answers = [
    series,
    movies,
    sonarrQueue,
    radarrQueue,
    ...episodes.filter((_, i) => !dueOf(shows[i])),
  ]
  if (!on || answers.some((q) => q.isEnabled && q.isPending)) return undefined
  // Reading when the queues were last polled redraws with every poll, so a search ends on screen too.
  const polled = Math.max(sonarrQueue.dataUpdatedAt, radarrQueue.dataUpdatedAt)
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
    return settled(known, inLibrary, asked, Math.max(Date.now(), polled))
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
