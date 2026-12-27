/**
 * Sonarr and Radarr, read-only, through the same-origin `/sonarr` and `/radarr` proxies that hold
 * their API keys (vite in development, nginx in the container). They own what is wanted, what has
 * aired, what is on disk and what is downloading, so their rows are kept as they send them, with
 * only the fields the client reads declared.
 */

export interface Series {
  id: number
  tvdbId: number
  /** `0` when Sonarr has no TMDB match. */
  tmdbId: number
  seriesType: string
  monitored: boolean
  seasons: { seasonNumber: number; monitored: boolean }[]
}

export interface Episode {
  id: number
  seriesId: number
  /** `0` when TVDB has not given the episode an id. */
  tvdbId: number
  seasonNumber: number
  episodeNumber: number
  absoluteEpisodeNumber?: number
  title: string
  airDateUtc?: string
  monitored: boolean
  hasFile: boolean
  /** When Sonarr last searched indexers for it; absent if it never has. */
  lastSearchTime?: string
}

export interface Movie {
  id: number
  tmdbId: number
  monitored: boolean
  hasFile: boolean
  /** Released in the form Radarr was told to wait for. */
  isAvailable: boolean
  lastSearchTime?: string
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
  status: string
  trackedDownloadState?: string
  statusMessages?: { title: string; messages: string[] }[]
}

async function request<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } })
  // Without the proxy the SPA fallback answers with index.html.
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`${path} responded with ${res.status}`)
  }
  return res.json() as Promise<T>
}

const queue = async (app: string) =>
  (await request<{ records: QueueItem[] }>(`/${app}/api/v3/queue?pageSize=1000`)).records

export const sonarr = {
  series: () => request<Series[]>('/sonarr/api/v3/series'),
  episodes: (seriesId: number) => request<Episode[]>(`/sonarr/api/v3/episode?seriesId=${seriesId}`),
  queue: () => queue('sonarr'),
}

export const radarr = {
  movies: () => request<Movie[]>('/radarr/api/v3/movie'),
  queue: () => queue('radarr'),
}
