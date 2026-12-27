import type { Episode, Movie, QueueItem, Series } from './api'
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

export const movieState = (m: Movie, queue: QueueItem[]): State =>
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

/** The states Sonarr and Radarr give what they track, which together make up a whole. */
const TRACKED: State[] = ['downloading', 'missing', 'unaired', 'unmonitored', 'here']

/** How many episodes (or films) of a standing Sonarr and Radarr track. */
export const tracked = (s: { counts: Counts }) =>
  TRACKED.reduce((n, state) => n + s.counts[state], 0)

/** The state that speaks for a set, or `undefined` for an empty one. */
export const leading = (counts: Counts) => STATES.find((s) => counts[s] > 0)

/** Where a film, a show or some of its seasons stands, with what the page says about it. */
export interface Standing {
  counts: Counts
  /** One row per download; Sonarr repeats a season pack for each episode in it. */
  downloads: QueueItem[]
  /** What the latest searches for the missing and downloading ones found. */
  searches: Search[]
  /** When Sonarr or Radarr last looked for a missing one. */
  lastSearch?: string
  /** When the next unaired episode airs. */
  nextAir?: string
}

/** Whether none of it is here or on its way, so that asking for it is what's left to do. */
export function open(s: Standing) {
  const state = leading(s.counts)
  return !s.counts.here && (state === 'unmonitored' || state === 'declined' || state === 'absent')
}

/** How much of the downloads' combined size has arrived. */
export function downloaded(s: Standing) {
  const size = s.downloads.reduce((sum, d) => sum + d.size, 0)
  return size ? 1 - s.downloads.reduce((sum, d) => sum + d.sizeleft, 0) / size : 0
}

const latest = (times: (string | undefined)[]) =>
  times
    .flatMap((t) => t ?? [])
    .sort()
    .at(-1)
const perDownload = (queue: QueueItem[]) => [
  ...new Map(queue.map((q) => [q.downloadId ?? q.id, q])).values(),
]

/** A show's `seasons`, or all of them but the specials. */
export function showStanding(
  s: Series,
  episodes: Episode[],
  queue: QueueItem[],
  searches: Search[],
  seasons?: number[],
  now = new Date(),
): Standing {
  const states = episodes
    .filter((e) => (seasons ? seasons.includes(e.seasonNumber) : e.seasonNumber > 0))
    .map((e) => ({ e, state: episodeState(e, s, queue, now) }))
  const inState = (state: State) => states.filter((x) => x.state === state).map((x) => x.e)
  const missing = inState('missing')
  return {
    counts: count(states.map((x) => x.state)),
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
  downloads: [],
  searches: [],
})

/**
 * A title's standing: what Sonarr or Radarr say (`known`) of what they track, else Jellyfin and
 * Seerr's `requests`. A request still waiting on an admin speaks for what they've been told to
 * skip, since Sonarr only starts wanting a season once it is approved.
 */
export function settled(known: Standing | undefined, inLibrary: boolean, requests: string[]) {
  if (!known || !tracked(known)) return untrackedStanding(inLibrary, requests)
  return open(known) && requests.includes('pending') ? untrackedStanding(false, requests) : known
}
