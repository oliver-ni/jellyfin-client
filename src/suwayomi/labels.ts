import type { State } from '@/arr/state'
import type { MangaRequest, MangaStatus } from './api'

export const MANGA_STATUS_LABEL: Record<MangaStatus, string | null> = {
  UNKNOWN: null,
  ONGOING: 'Ongoing',
  COMPLETED: 'Completed',
  LICENSED: 'Licensed',
  PUBLISHING_FINISHED: 'Finished',
  CANCELLED: 'Cancelled',
  ON_HIATUS: 'On hiatus',
}

/** Where a requested title sits among the Requests page's groups, by its chapters. */
export function mangaGroup(m: MangaRequest): State {
  if (m.queued > 0) return 'downloading'
  if (m.chapters > 0 && m.downloaded >= m.chapters) return 'here'
  return m.downloaded > 0 ? 'missing' : 'requested'
}

export const chapters = (n: number) => `${n} chapter${n === 1 ? '' : 's'}`

/** `12 of 40 chapters` over what's queued or missing. */
export function mangaProgress(m: MangaRequest) {
  if (m.chapters === 0) return null
  return {
    active: m.queued > 0,
    faint: m.queued === 0,
    fraction: m.downloaded / m.chapters,
    label: `${m.downloaded} of ${chapters(m.chapters)}`,
    detail:
      m.queued > 0 ? `Downloading ${chapters(m.queued)}` : `${m.chapters - m.downloaded} missing`,
  }
}
