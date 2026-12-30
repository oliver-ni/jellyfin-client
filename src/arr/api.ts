/**
 * Sonarr and Radarr, read-only but for `refreshDownloads`, through the same-origin `/sonarr` and
 * `/radarr` proxies that hold their API keys (vite in development, nginx in the container). They own what is wanted, what has
 * aired, what is on disk and what is downloading, so their rows are kept as they send them, with
 * only the fields the client reads declared.
 */

export interface Series {
  id: number
  tvdbId: number
  /** `0` when Sonarr has no TMDB match. */
  tmdbId: number
  title: string
  seriesType: string
  monitored: boolean
  seasons: { seasonNumber: number; monitored: boolean }[]
  statistics?: { episodeFileCount: number }
}

/** A file on disk; `relativePath` is what the app renamed it to. */
export interface MediaFile {
  id: number
  relativePath: string
  /** The release's name, when the app could tell which release the file is. */
  sceneName?: string
  releaseGroup?: string
  quality: { quality: { name: string } }
}

export interface Episode {
  id: number
  /** `0` when TVDB has not given the episode an id. */
  tvdbId: number
  seasonNumber: number
  episodeNumber: number
  title: string
  absoluteEpisodeNumber?: number
  airDateUtc?: string
  monitored: boolean
  hasFile: boolean
  /** When Sonarr last searched indexers for it; absent if it never has. */
  lastSearchTime?: string
  /** Only when asked for. */
  episodeFile?: MediaFile
}

/** An episode file's arrival in the library. */
export interface EpisodeImport {
  /** The release's name, else the file's own from before Sonarr renamed it. */
  sourceTitle: string
  data: { fileId?: string }
}

export interface Movie {
  id: number
  tmdbId: number
  title: string
  monitored: boolean
  hasFile: boolean
  /** Released in the form Radarr was told to wait for. */
  isAvailable: boolean
  lastSearchTime?: string
  /** `originalFilePath` is from before Radarr renamed it. */
  movieFile?: MediaFile & { originalFilePath?: string }
}

/**
 * Sonarr's series for a show request: by TVDB id, the one id Sonarr has for every show, or by
 * TMDB id for a request Seerr recorded without one.
 */
export const seriesFor = (all: Series[] | undefined, r: { tvdbId?: number; tmdbId: number }) =>
  all?.find((s) => (r.tvdbId ? s.tvdbId === r.tvdbId : s.tmdbId === r.tmdbId))

/** One download; Sonarr lists a season pack once per episode, sharing a `downloadId`. */
export interface QueueItem {
  id: number
  downloadId?: string
  seriesId?: number
  episodeId?: number
  movieId?: number
  /** The release's name. */
  title: string
  size: number
  sizeleft: number
  timeleft?: string
  trackedDownloadState?: string
}

async function request<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } })
  // Without the proxy the SPA fallback answers with index.html.
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`${path} responded with ${res.status}`)
  }
  return res.json() as Promise<T>
}

export type App = 'sonarr' | 'radarr'

const queue = async (app: App) =>
  (await request<{ records: QueueItem[] }>(`/${app}/api/v3/queue?pageSize=1000`)).records

/**
 * Has the app ask its download clients how far along they are, which it otherwise does once a
 * minute. It answers before it is done; a host whose proxy lacks the route keeps that minute.
 */
export const refreshDownloads = (app: App) =>
  fetch(`/${app}/refresh-downloads`, { method: 'POST' }).catch(() => undefined)

export const sonarr = {
  series: () => request<Series[]>('/sonarr/api/v3/series'),
  episodes: (seriesId: number) => request<Episode[]>(`/sonarr/api/v3/episode?seriesId=${seriesId}`),
  episodesWithFiles: (seriesId: number) =>
    request<Episode[]>(`/sonarr/api/v3/episode?seriesId=${seriesId}&includeEpisodeFile=true`),
  // The proxies admit only this event type: the others carry download links with indexer keys.
  imports: (seriesId: number) =>
    request<EpisodeImport[]>(`/sonarr/api/v3/history/series?seriesId=${seriesId}&eventType=3`),
  queue: () => queue('sonarr'),
}

export const radarr = {
  movies: () => request<Movie[]>('/radarr/api/v3/movie'),
  queue: () => queue('radarr'),
}
