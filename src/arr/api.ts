/**
 * Sonarr, read-only, through the same-origin `/sonarr` proxy that holds its API key (vite in
 * development, nginx in the container). It owns what is wanted, what has aired, what is on disk
 * and what is downloading, so its rows are kept as it sends them, with only the fields the client
 * reads declared.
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
  /** Shared by episodes combined in one file; `0` without one. */
  episodeFileId: number
  /** When Sonarr last searched indexers for it; absent if it never has. */
  lastSearchTime?: string
}

/** One download; Sonarr lists a season pack once per episode, sharing a `downloadId`. */
export interface QueueItem {
  id: number
  downloadId?: string
  seriesId?: number
  episodeId?: number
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

export const sonarr = {
  series: () => request<Series[]>('/sonarr/api/v3/series'),
  episodes: (seriesId: number) => request<Episode[]>(`/sonarr/api/v3/episode?seriesId=${seriesId}`),
  queue: async () =>
    (await request<{ records: QueueItem[] }>('/sonarr/api/v3/queue?pageSize=1000')).records,
}
