/**
 * What Sonarr's and Radarr's latest searches found, and why they rejected it. Neither app keeps
 * that, so whoever hosts the client may collect it and serve it at `/request-reasons.json`;
 * without the file nothing is known.
 */

import { queryOptions } from '@tanstack/react-query'

export interface Release {
  title: string
  /** The app's own messages; empty when it accepted the release. */
  rejections: string[]
  /** Set on the one being downloaded now. */
  downloading?: boolean
}

export interface Search {
  at: string
  releases: Release[]
}

/** By what Sonarr searched for: `S02`, or `S02E05 (17)` with the absolute number. */
export type SeriesSearches = Record<string, Search & { episodes: number[] }>

export interface Reasons {
  /** By Sonarr's series id. */
  tv: Record<string, SeriesSearches>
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

export interface NamedSearch extends Search {
  /** What was searched for, unless it's the film itself. */
  name?: string
}

/** What `searches` came to in a line, with the searches themselves when they found something. */
export function outcome(searches: NamedSearch[]): { text: string; searches?: NamedSearch[] } {
  const releases = searches.flatMap((s) => s.releases)
  const found = new Set(releases.map((r) => r.title)).size
  if (found === 0) return { text: 'No torrents found' }
  const accepted = new Set(releases.filter((r) => !r.rejections.length).map((r) => r.title)).size
  const verdict = accepted ? `${accepted} accepted` : found === 1 ? 'rejected' : 'all rejected'
  return { text: `${found} ${found === 1 ? 'torrent' : 'torrents'} found, ${verdict}`, searches }
}

/** `searches` with the releases among `downloads` marked, when the client kept their names. */
export function markDownloading(searches: NamedSearch[], downloads: { title: string }[]) {
  const names = new Set(downloads.map((d) => d.title))
  return searches.map((s) => ({
    ...s,
    releases: s.releases.map((r) => ({ ...r, downloading: names.has(r.title) })),
  }))
}

/** The searches that covered any of `episodes` (Sonarr's ids), in season order. */
export function searchesFor(episodes: number[], searches: SeriesSearches): NamedSearch[] {
  return Object.entries(searches)
    .filter(([, s]) => s.episodes.some((id) => episodes.includes(id)))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, s]) => ({ ...s, name: name.replace(/^S0*(\d+)$/, 'Season $1') }))
}
