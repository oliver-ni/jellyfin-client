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

/** A film's search has Radarr's `movieId`, a show's the rest: Sonarr's ids and what it searched for. */
export interface Search {
  at: string
  releases: Release[]
  movieId?: number
  seriesId?: number
  episodeIds?: number[]
  seasonNumber?: number
  /** `null` when it searched for the whole season. */
  episodeNumber?: number | null
  absoluteEpisodeNumber?: number | null
}

export const requestReasonsQuery = () =>
  queryOptions({
    queryKey: ['request-reasons'],
    queryFn: async (): Promise<Search[]> => {
      const res = await fetch('/request-reasons.json')
      // Without the file the SPA fallback answers with index.html.
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
        return []
      }
      return res.json() as Promise<Search[]>
    },
    staleTime: 60_000,
    retry: false,
  })

/** What `searches` came to in a line, with the searches themselves when they found something. */
export function outcome(searches: Search[]): { text: string; searches?: Search[] } {
  const releases = searches.flatMap((s) => s.releases)
  const found = new Set(releases.map((r) => r.title)).size
  if (found === 0) return { text: 'No torrents found' }
  const accepted = new Set(releases.filter((r) => !r.rejections.length).map((r) => r.title)).size
  const verdict = accepted ? `${accepted} accepted` : found === 1 ? 'rejected' : 'all rejected'
  return { text: `${found} ${found === 1 ? 'torrent' : 'torrents'} found, ${verdict}`, searches }
}

/** `searches` with the releases among `downloads` marked, when the client kept their names. */
export function markDownloading(searches: Search[], downloads: { title: string }[]) {
  const names = new Set(downloads.map((d) => d.title))
  return searches.map((s) => ({
    ...s,
    releases: s.releases.map((r) => ({ ...r, downloading: names.has(r.title) })),
  }))
}

const order = (s: Search) => (s.seasonNumber ?? 0) * 10_000 + (s.episodeNumber ?? 0)

/** The searches that covered any of `episodes` (Sonarr's ids), in season order. */
export function searchesFor(episodes: number[], searches: Search[]): Search[] {
  return searches
    .filter((s) => s.episodeIds?.some((id) => episodes.includes(id)))
    .sort((a, b) => order(a) - order(b))
}
