import type { Episode, QueueItem, Series } from './api'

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
  'here',
  'requested',
  'declined',
  'absent',
] as const
export type State = (typeof STATES)[number]

/** What Sonarr and Radarr both say of a thing they track. */
interface Tracked {
  hasFile: boolean
  monitored: boolean
  aired: boolean
  queued: boolean
}

const tracked = (t: Tracked): State =>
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
  tracked({
    hasFile: e.hasFile,
    queued: queue.some((q) => q.episodeId === e.id),
    monitored:
      s.monitored &&
      e.monitored &&
      s.seasons.some((x) => x.seasonNumber === e.seasonNumber && x.monitored),
    aired: e.airDateUtc !== undefined && new Date(e.airDateUtc) <= now,
  })

/** A title Sonarr and Radarr don't have, with Seerr's status for each request of it. */
export const untrackedState = (inLibrary: boolean, requests: string[]): State =>
  inLibrary
    ? 'here'
    : requests.some((status) => status === 'pending' || status === 'approved')
      ? 'requested'
      : requests.length > 0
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
