import type { Episode, QueueItem, Series } from './api'
import { formatDate, timeAgo } from '@/lib/format'
import type { RequestGroup } from '@/lib/request-groups'
import { outcome, searchesFor, type NamedSearch, type SeriesSearches } from '@/lib/request-reasons'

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

const BLOCKED = ['importBlocked']
const FAILED = ['failedPending', 'failed']
const DOWNLOADING = ['downloading', 'importPending', 'importing']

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
  episodes: Episode[],
  queue: QueueItem[],
  owned: ReadonlyMap<number, number> | null = null,
  searches: SeriesSearches = {},
  now = new Date(),
): Holdup {
  const watched = s.seasons.filter(
    (x) => s.monitored && x.monitored && seasons.includes(x.seasonNumber),
  )
  if (watched.length === 0) return { text: 'Not monitored' }
  const absent = episodes.filter((e) => !e.hasFile && seasons.includes(e.seasonNumber))
  const missing = absent.filter((e) => watched.some((x) => x.seasonNumber === e.seasonNumber))
  const hasAired = (e: Episode) => e.airDateUtc !== undefined && new Date(e.airDateUtc) <= now
  const aired = missing.filter(hasAired)
  const wanted = aired.filter((e) => e.monitored)
  const made = searchesFor(
    wanted.map((e) => e.id),
    searches,
  )
  const found = outcome(made)
  const queued = (states: string[]) =>
    queue.some(
      (q) =>
        states.includes(q.trackedDownloadState ?? '') && missing.some((e) => e.id === q.episodeId),
    )
  if (queued(BLOCKED)) return { ...found, text: 'Downloaded, import blocked' }
  if (queued(DOWNLOADING)) return { ...found, text: 'Downloading', group: 'downloading' }
  if (queued(FAILED)) return { ...found, text: 'Download failed' }
  if (wanted.length > 0) {
    if (made.length > 0) return found
    const last = wanted
      .flatMap((e) => e.lastSearchTime ?? [])
      .sort()
      .at(-1)
    return { text: last ? `Last searched ${timeAgo(last, now)}` : 'Not searched yet' }
  }
  if (aired.length > 0) return { text: `${aired.length} not monitored` }
  const files = (season: number) =>
    new Set(
      episodes.filter((e) => e.hasFile && e.seasonNumber === season).map((e) => e.episodeFileId),
    ).size
  if (missing.length === 0 || (owned && seasons.some((n) => (owned.get(n) ?? 0) < files(n)))) {
    return { text: 'Downloaded, not in the library yet' }
  }
  const next = formatDate(missing.flatMap((e) => e.airDateUtc ?? []).sort()[0])
  return {
    text: next ? `Next episode ${next}` : 'Not aired yet',
    group: absent.some(hasAired) ? undefined : 'upcoming',
  }
}
