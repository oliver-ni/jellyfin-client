import { Clock, DownloadSimple, Plus, Prohibit, type Icon } from '@phosphor-icons/react'
import {
  DOWNLOAD_STATES,
  type Availability,
  type Download,
  type DownloadState,
  type MediaType,
  type Season,
} from './api'
import type { ProgressValue } from '@/components/Progress'
import { episodes, timeLeft } from '@/lib/format'

export const MEDIA_TYPE_LABEL: Record<MediaType, string> = { movie: 'Film', tv: 'Series' }

/** Short state shown next to a title; `null` for the plain "not here" states. */
export const AVAILABILITY_LABEL: Record<Availability, string | null> = {
  unknown: null,
  deleted: null,
  pending: 'Requested',
  processing: 'On its way',
  partial: 'Some seasons in library',
  available: 'In your library',
  blocklisted: 'Unavailable',
}

/** What a season's state looks like at a glance: requestable, waiting, downloading or refused. */
export const AVAILABILITY_ICON: Record<Availability, Icon | null> = {
  unknown: Plus,
  deleted: Plus,
  partial: null,
  pending: Clock,
  processing: DownloadSimple,
  blocklisted: Prohibit,
  available: null,
}

/**
 * One line on a season: how many episodes, and how many of them the library already holds.
 * Says outright when none are, since the rest of Seerr's news sits in a pill beside it.
 */
export function seasonLabel(s: Season, owned: number): string {
  return owned
    ? `${owned} of ${episodes(s.episodeCount)}`
    : `${episodes(s.episodeCount)} · Not in your library`
}

/** What the client is doing with a parked download; `null` while it moves. */
const DOWNLOAD_STATE_NOTE: Record<DownloadState, string | null> = {
  downloading: null,
  importing: null,
  queued: 'queued',
  paused: 'paused',
  stalled: 'stalled',
}

const verb = (state: DownloadState) => (state === 'importing' ? 'Importing' : 'Downloading')

/** `episode 7`, `episodes 3–5`, or `4 episodes` when they don't run in sequence. */
function range(noun: string, numbers: number[]): string {
  const [first, last] = [numbers[0], numbers[numbers.length - 1]]
  if (numbers.length === 1) return `${noun} ${first}`
  if (last === first + numbers.length - 1) return `${noun}s ${first}–${last}`
  return `${numbers.length} ${noun}s`
}

const distinct = (ns: number[]) => [...new Set(ns)].sort((a, b) => a - b)

/**
 * Which part of a show the downloads cover: episodes of one season when `episodeCount` says how
 * long that season is, seasons of the title otherwise. `null` for a film, which has no parts.
 */
function part(downloads: Download[], episodeCount?: number): string | null {
  const episodes = downloads.flatMap((d) => d.episodes)
  if (episodes.length === 0) return null
  if (episodeCount === undefined) return range('season', distinct(episodes.map((e) => e.season)))
  const numbers = distinct(episodes.map((e) => e.number))
  return numbers.length >= episodeCount ? 'whole season' : range('episode', numbers)
}

/** Tooltip for a set of downloads: their release names, one per line. */
export const releaseNames = (downloads: Download[]) => downloads.map((d) => d.title).join('\n')

export interface Progress extends ProgressValue {
  state: DownloadState | null
}

/**
 * How far along a set of downloads is, or `null` when nothing is downloading. The liveliest
 * download's state stands for the set, over the `part` of the show it covers — episodes of one
 * season when `episodeCount` says how long that season is, seasons of the title otherwise. The
 * percentage is of the releases' combined size; a queue with no size yet is 0%. A download the
 * client has parked says so after the percentage (`41% · queued`) instead of a time left.
 */
export function progress(
  downloads: Download[],
  episodeCount?: number,
): (Progress & { state: DownloadState }) | null {
  const state = DOWNLOAD_STATES.find((s) => downloads.some((d) => d.state === s))
  if (!state) return null
  const size = downloads.reduce((sum, d) => sum + d.size, 0)
  const left = downloads.reduce((sum, d) => sum + d.sizeLeft, 0)
  const fraction = size ? 1 - left / size : 0
  const eta = state === 'downloading' ? timeLeft(downloads.map((d) => d.timeLeft)) : null
  return {
    state,
    fraction,
    status: [verb(state), part(downloads, episodeCount)].filter(Boolean).join(' '),
    detail: [`${Math.round(fraction * 100)}%`, DOWNLOAD_STATE_NOTE[state] ?? eta]
      .filter(Boolean)
      .join(' · '),
  }
}
