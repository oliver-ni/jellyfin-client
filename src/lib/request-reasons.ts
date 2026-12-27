/**
 * Why Sonarr's and Radarr's last searches downloaded nothing (`WEBDL-720p is not wanted in profile (4 releases)`). Neither app
 * keeps that, so whoever hosts the client may collect it and serve it at `/request-reasons.json`;
 * without the file nothing is known.
 */

import { queryOptions } from '@tanstack/react-query'

interface Search {
  at: string
  /** A line per message; `null` when the search did find something to download. */
  reason: string | null
}

/** By season number. */
export type SeasonReasons = Record<string, Search>

export interface Reasons {
  /** By Sonarr's series id. */
  tv: Record<string, SeasonReasons>
  /** By Radarr's movie id. */
  movie: Record<string, Search>
}

export const requestReasonsQuery = () =>
  queryOptions({
    queryKey: ['request-reasons'],
    queryFn: async (): Promise<Reasons> => {
      const res = await fetch('/request-reasons.json')
      // Without the file the SPA fallback answers with index.html.
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
        return { tv: {}, movie: {} }
      }
      return res.json() as Promise<Reasons>
    },
    staleTime: 60_000,
    retry: false,
  })

const NOT_FOUND = 'No copies found'

/** A search's outcome in a line, with the apps' messages as its `details` when it found something. */
export function outcome(reason: string): { text: string; details?: string } {
  const lines = reason.split('\n').map((l) => l.replace(/^Season \d+: /, ''))
  return lines.every((l) => l === NOT_FOUND)
    ? { text: NOT_FOUND }
    : { text: 'No suitable copies found', details: reason }
}

/** The reason the `seasons` share, or each one's own on a line of its season. */
export function seasonReasons(seasons: number[], reasons: SeasonReasons): string | null {
  const distinct = [...new Set(seasons)].sort((a, b) => a - b)
  const known = distinct.flatMap((n) => {
    const reason = reasons[n]?.reason
    return reason ? [{ n, reason }] : []
  })
  if (known.length === 0) return null
  if (known.length === distinct.length && known.every((k) => k.reason === known[0].reason)) {
    return known[0].reason
  }
  return known.map((k) => `Season ${k.n}: ${k.reason}`).join('\n')
}
