/**
 * Sonarr, read-only, through the same-origin `/sonarr` proxy that holds its API key (vite in
 * development, nginx in the container). Seerr only relays what Sonarr is actively fetching; why a
 * season it approved still isn't in the library — unmonitored, not aired, searched and nothing
 * found, downloaded but stuck at import — is only known here.
 */

import { formatDate, timeAgo } from '@/lib/format'
import type { RequestGroup } from '@/lib/request-groups'
import { outcome, searchesFor, type NamedSearch, type SeriesSearches } from '@/lib/request-reasons'

const BASE = '/sonarr/api/v3'

/** Where a grabbed release for an episode stands: fetching, done but held back from import, or failed. */
export type QueueState = 'downloading' | 'blocked' | 'failed'

export interface Episode {
  id: number
  tvdbId: number | null
  season: number
  number: number
  absolute: number | null
  hasFile: boolean
  monitored: boolean
  airDate: string | null
  /** When Sonarr last searched indexers for it; `null` if it never has. */
  lastSearch: string | null
  queue: QueueState | null
}

export interface Series {
  tvdbId: number
  type: string
  monitored: boolean
  seasons: { number: number; monitored: boolean }[]
  episodes: Episode[]
}

interface RawSeries {
  tvdbId: number
  seriesType: string
  monitored: boolean
  seasons: { seasonNumber: number; monitored: boolean }[]
}

interface RawEpisode {
  id: number
  tvdbId?: number
  seasonNumber: number
  episodeNumber: number
  absoluteEpisodeNumber?: number | null
  hasFile: boolean
  monitored: boolean
  airDateUtc?: string
  lastSearchTime?: string | null
}

interface RawQueue {
  records: { episodeId: number; trackedDownloadState: string }[]
}

const QUEUE_STATE: Record<string, QueueState> = {
  downloading: 'downloading',
  importPending: 'downloading',
  importing: 'downloading',
  importBlocked: 'blocked',
  failedPending: 'failed',
  failed: 'failed',
}

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json' } })
  // Without the proxy the SPA fallback answers with index.html.
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Sonarr responded with ${res.status}`)
  }
  return res.json() as Promise<T>
}

/** `true` when the proxy reaches a Sonarr. */
export function isConfigured(): Promise<boolean> {
  return request('/system/status').then(
    () => true,
    () => false,
  )
}

/** A series by Sonarr's own id, which Seerr keeps on media it has sent there. */
export async function series(id: number): Promise<Series> {
  const [raw, episodes, queue] = await Promise.all([
    request<RawSeries>(`/series/${id}`),
    request<RawEpisode[]>(`/episode?seriesId=${id}`),
    request<RawQueue>(`/queue?seriesIds=${id}&pageSize=1000`),
  ])
  const queued = new Map(queue.records.map((q) => [q.episodeId, q.trackedDownloadState]))
  return {
    tvdbId: raw.tvdbId,
    type: raw.seriesType,
    monitored: raw.monitored,
    seasons: raw.seasons.map((s) => ({ number: s.seasonNumber, monitored: s.monitored })),
    episodes: episodes.map((e) => ({
      id: e.id,
      tvdbId: e.tvdbId ?? null,
      season: e.seasonNumber,
      number: e.episodeNumber,
      absolute: e.absoluteEpisodeNumber ?? null,
      hasFile: e.hasFile,
      monitored: e.monitored,
      airDate: e.airDateUtc ?? null,
      lastSearch: e.lastSearchTime ?? null,
      queue: QUEUE_STATE[queued.get(e.id) ?? ''] ?? null,
    })),
  }
}

export interface Holdup {
  text: string
  /** What the searches for the missing episodes found, if anything. */
  searches?: NamedSearch[]
  /**
   * Where Sonarr knows better than Seerr which group the request belongs in: it is fetching a
   * release Seerr's copy of the queue has not caught up to, or everything that has aired is here.
   */
  group?: Extract<RequestGroup, 'downloading' | 'upcoming'>
}

/**
 * Why the requested `seasons` aren't in the library, as far as Sonarr can tell: it isn't watching
 * them, a download is stuck at import (or failed, or still running), it looked and took nothing
 * (with what it found from `searches`, when that's known) or hasn't looked, they haven't aired, or it has
 * them and Jellyfin hasn't caught up. `owned` is how many episodes Jellyfin has per season number,
 * when known.
 */
export function holdup(
  seasons: number[],
  s: Series,
  owned: ReadonlyMap<number, number> | null = null,
  searches: SeriesSearches = {},
  now = new Date(),
): Holdup {
  const watched = s.seasons.filter((x) => s.monitored && x.monitored && seasons.includes(x.number))
  if (watched.length === 0) return { text: 'Not monitored' }
  const absent = s.episodes.filter((e) => !e.hasFile && seasons.includes(e.season))
  const missing = absent.filter((e) => watched.some((x) => x.number === e.season))
  const hasAired = (e: Episode) => e.airDate !== null && new Date(e.airDate) <= now
  const aired = missing.filter(hasAired)
  const wanted = aired.filter((e) => e.monitored)
  const made = searchesFor(
    wanted.map((e) => e.id),
    searches,
  )
  const found = outcome(made)
  const queue = (state: QueueState) => missing.some((e) => e.queue === state)
  if (queue('blocked')) return { ...found, text: 'Downloaded, import blocked' }
  if (queue('downloading')) return { ...found, text: 'Downloading', group: 'downloading' }
  if (queue('failed')) return { ...found, text: 'Download failed' }
  if (wanted.length > 0) {
    if (made.length > 0) return found
    const last = wanted
      .flatMap((e) => e.lastSearch ?? [])
      .sort()
      .at(-1)
    return { text: last ? `Last searched ${timeAgo(last, now)}` : 'Not searched yet' }
  }
  if (aired.length > 0) return { text: `${aired.length} not monitored` }
  const files = (season: number) =>
    s.episodes.filter((e) => e.hasFile && e.season === season).length
  if (missing.length === 0 || (owned && seasons.some((n) => (owned.get(n) ?? 0) < files(n)))) {
    return { text: 'Downloaded, not in the library yet' }
  }
  const next = formatDate(missing.flatMap((e) => e.airDate ?? []).sort()[0])
  return {
    text: next ? `Next episode ${next}` : 'Not aired yet',
    group: absent.some(hasAired) ? undefined : 'upcoming',
  }
}
