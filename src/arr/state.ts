import type { Episode, Movie, QueueItem, Series } from './api'
import { episodes as episodeCount } from '@/lib/format'
import type { Asked } from '@/seerr/api'
import { searchesFor, type Search } from '@/lib/request-reasons'

/**
 * Where one episode or film stands. Sonarr and Radarr decide for what they track; for the rest
 * Jellyfin's copy counts as `here` and Seerr's requests say whether it has been asked for. Listed
 * in the order that speaks for a set: a season with one episode downloading is downloading.
 */
export const STATES = [
  'downloading',
  'missing',
  'unaired',
  'unmonitored',
  'requested',
  'here',
  'declined',
  'absent',
] as const
export type State = (typeof STATES)[number]

/** A state as the heading of the requests in it. */
export const STATE_LABEL: Record<State, string> = {
  downloading: 'Downloading now',
  missing: 'Missing',
  unaired: 'Waiting for next episode',
  unmonitored: 'Not monitored',
  requested: 'Requested',
  here: 'In your library',
  declined: 'Declined',
  absent: 'No longer in the library',
}

/** What Sonarr and Radarr both say of a thing they track. */
interface Tracked {
  hasFile: boolean
  monitored: boolean
  aired: boolean
  queued: boolean
}

const trackedState = (t: Tracked): State =>
  t.hasFile
    ? 'here'
    : t.queued
      ? 'downloading'
      : !t.monitored
        ? 'unmonitored'
        : t.aired
          ? 'missing'
          : 'unaired'

export const episodeState = (e: Episode, s: Series, queue: QueueItem[], now = new Date()): State =>
  trackedState({
    hasFile: e.hasFile,
    queued: queue.some((q) => q.episodeId === e.id),
    monitored:
      s.monitored &&
      e.monitored &&
      s.seasons.some((x) => x.seasonNumber === e.seasonNumber && x.monitored),
    aired: e.airDateUtc !== undefined && new Date(e.airDateUtc) <= now,
  })

const movieState = (m: Movie, queue: QueueItem[]): State =>
  trackedState({
    hasFile: m.hasFile,
    queued: queue.some((q) => q.movieId === m.id),
    monitored: m.monitored,
    aired: m.isAvailable,
  })

/** A title Sonarr and Radarr don't have, with Seerr's status for each request of it. */
export const untrackedState = (inLibrary: boolean, requests: string[]): State =>
  inLibrary
    ? 'here'
    : requests.some((status) => status === 'pending' || status === 'approved')
      ? 'requested'
      : requests.some((status) => status === 'declined' || status === 'failed')
        ? 'declined'
        : 'absent'

export type Counts = Record<State, number>

export function count(states: State[]): Counts {
  const counts = Object.fromEntries(STATES.map((s) => [s, 0])) as Counts
  for (const s of states) counts[s]++
  return counts
}

/** The state that speaks for a set, or `undefined` for an empty one. */
export const leading = (counts: Counts) => STATES.find((s) => counts[s] > 0)

/** Where a film, a show or some of its seasons stands, with what the page says about it. */
export interface Standing {
  counts: Counts
  /** How many episodes (or films) of it Sonarr or Radarr track. */
  tracked: number
  /** One row per download; Sonarr repeats a season pack for each episode in it. */
  downloads: QueueItem[]
  /** What the latest searches for the missing and downloading ones found. */
  searches: Search[]
  /** When Sonarr or Radarr last looked for a missing one. */
  lastSearch?: string
  /** When the next unaired episode airs. */
  nextAir?: string
  /** What is going on between the apps, which none of them reports. */
  working?: 'Requested' | 'Searching' | 'Adding to library'
}

type Asks = Asked['requests']

/** When the latest request still being acted on was approved; a search takes minutes at most. */
export function askedAt(requests: Asks, now = Date.now()) {
  const at = Math.max(
    ...requests.filter((r) => r.status === 'approved').map((r) => Date.parse(r.updatedAt)),
  )
  return now - at < 5 * 60_000 ? at : undefined
}

/** Whether the search a request made at `asked` starts has yet to end. */
export const unsearched = (lastSearch: string | undefined, asked: number) =>
  !lastSearch || Date.parse(lastSearch) < asked

function workingOn(s: Standing, inLibrary: boolean, requests: Asks, now: number) {
  const state = leading(s.counts)
  if (state === 'here') {
    const awaited = !inLibrary && requests.some((r) => r.status === 'approved')
    return awaited ? 'Adding to library' : undefined
  }
  const asked = askedAt(requests, now)
  if (asked === undefined) return undefined
  if (state === 'requested') return 'Requested'
  // What a search grabs takes a few seconds to show in the queue.
  const searching = unsearched(s.lastSearch, asked) || now - Date.parse(s.lastSearch ?? '') < 20_000
  return state === 'missing' && searching ? 'Searching' : undefined
}

/** Whether none of it is here or on its way, so that asking for it is what's left to do. */
export function open(s: Standing) {
  const state = leading(s.counts)
  return !s.counts.here && (state === 'unmonitored' || state === 'declined' || state === 'absent')
}

/** How much of the downloads' combined size has arrived. */
export function downloaded(downloads: QueueItem[]) {
  const size = downloads.reduce((sum, d) => sum + d.size, 0)
  return size ? 1 - downloads.reduce((sum, d) => sum + d.sizeleft, 0) / size : 0
}

const latest = (times: (string | undefined)[]) =>
  times
    .flatMap((t) => t ?? [])
    .sort()
    .at(-1)
const perDownload = (queue: QueueItem[]) => [
  ...new Map(queue.map((q) => [q.downloadId ?? q.id, q])).values(),
]

/** A show's `seasons`, or all of them but the specials when none is named. */
export function showStanding(
  s: Series,
  episodes: Episode[],
  queue: QueueItem[],
  searches: Search[],
  seasons: number[] = [],
  now = new Date(),
): Standing {
  const states = episodes
    .filter((e) => (seasons.length ? seasons.includes(e.seasonNumber) : e.seasonNumber > 0))
    .map((e) => ({ e, state: episodeState(e, s, queue, now) }))
  const inState = (state: State) => states.filter((x) => x.state === state).map((x) => x.e)
  const missing = inState('missing')
  return {
    counts: count(states.map((x) => x.state)),
    tracked: states.length,
    downloads: perDownload(queue.filter((q) => states.some((x) => x.e.id === q.episodeId))),
    searches: searchesFor(
      [...missing, ...inState('downloading')].map((e) => e.id),
      searches,
    ),
    lastSearch: latest(missing.map((e) => e.lastSearchTime)),
    nextAir: inState('unaired')
      .flatMap((e) => e.airDateUtc ?? [])
      .sort()[0],
  }
}

export function movieStanding(m: Movie, queue: QueueItem[], searches: Search[]): Standing {
  const state = movieState(m, queue)
  return {
    counts: count([state]),
    tracked: 1,
    downloads: perDownload(queue.filter((q) => q.movieId === m.id)),
    searches:
      state === 'missing' || state === 'downloading'
        ? searches.filter((s) => s.movieId === m.id)
        : [],
    lastSearch: m.lastSearchTime,
  }
}

export const untrackedStanding = (inLibrary: boolean, requests: string[]): Standing => ({
  counts: count([untrackedState(inLibrary, requests)]),
  tracked: 0,
  downloads: [],
  searches: [],
})

/**
 * A title's standing: what Sonarr or Radarr say (`known`) of what they track, else Jellyfin and
 * Seerr's `requests`. A request still waiting on an admin speaks for what they've been told to
 * skip, since Sonarr only starts wanting a season once it is approved.
 */
export function settled(
  known: Standing | undefined,
  inLibrary: boolean,
  requests: Asks,
  now = Date.now(),
): Standing {
  const statuses = requests.map((r) => r.status)
  const standing = !known?.tracked
    ? untrackedStanding(inLibrary, statuses)
    : open(known) && statuses.includes('pending')
      ? untrackedStanding(false, statuses)
      : known
  return { ...standing, working: workingOn(standing, inLibrary, requests, now) }
}

/** One release in Sonarr's or Radarr's queue, with what it will bring. */
export interface Download {
  item: QueueItem
  title: string
  /** `Season 3` or `S2 E8`; absent for a film. */
  part?: string
  /** The episode's name, or how many there are. */
  detail?: string
}

const FAILED = ['importBlocked', 'failedPending', 'failed']
export const stuck = (q: QueueItem) => FAILED.includes(q.trackedDownloadState ?? '')

/** The stuck ones first, then the closest to done. */
export const byProgress = (a: Download, b: Download) =>
  Number(stuck(b.item)) - Number(stuck(a.item)) || downloaded([b.item]) - downloaded([a.item])

/** A show's downloads, given all its episodes. */
export function showDownloads(s: Series, episodes: Episode[], queue: QueueItem[]): Download[] {
  const rows = queue.filter((q) => q.seriesId === s.id)
  return perDownload(rows).map((item) => {
    const ids = rows
      .filter((q) => q === item || (q.downloadId && q.downloadId === item.downloadId))
      .map((q) => q.episodeId)
    return {
      item,
      title: s.title,
      ...contents(
        episodes.filter((e) => ids.includes(e.id)),
        episodes,
      ),
    }
  })
}

function contents(some: Episode[], all: Episode[]): Pick<Download, 'part' | 'detail'> {
  const sorted = some.toSorted(
    (a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
  )
  const [first, last] = [sorted[0], sorted.at(-1)]
  if (!first || !last) return {}
  const season = first.seasonNumber
  const detail = first === last ? first.title : episodeCount(sorted.length)
  if (season !== last.seasonNumber)
    return { part: `Seasons ${season}–${last.seasonNumber}`, detail }
  if (sorted.length > 1 && sorted.length === all.filter((e) => e.seasonNumber === season).length) {
    return { part: season ? `Season ${season}` : 'Specials', detail }
  }
  const to = first === last ? '' : `–${last.episodeNumber}`
  return { part: `S${season} E${first.episodeNumber}${to}`, detail }
}

export const movieDownloads = (movies: Movie[], queue: QueueItem[]): Download[] =>
  perDownload(queue).flatMap((item) => {
    const movie = movies.find((m) => m.id === item.movieId)
    return movie ? [{ item, title: movie.title }] : []
  })
