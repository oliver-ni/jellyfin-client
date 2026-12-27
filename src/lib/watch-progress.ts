/**
 * Where the server's other users are in a show. Jellyfin gives a user only their own progress, so
 * whoever hosts the client may serve everyone's at `/watch-progress/<series id>`, to requests
 * carrying a Jellyfin token that can open the show; without it nobody is shown.
 */

import { queryOptions, useQuery } from '@tanstack/react-query'
import { authorizationHeader, getSession } from './session'

interface Progress {
  userId: string
  name: string
  /** The episode of the show they played last. */
  episodeId: string
  /** How far into it they are; 100 once they have watched it. */
  percent: number
}

export interface Watcher extends Progress {
  color: string
}

const COLORS = ['#3d8a5f', '#8a4fb8', '#a8732e', '#b8505f', '#b04a8a', '#3b6fb5']

const watchProgressQuery = (userId: string, seriesId: string) =>
  queryOptions({
    queryKey: ['watch-progress', userId, seriesId],
    queryFn: async (): Promise<Progress[]> => {
      const res = await fetch(`/watch-progress/${seriesId}`, {
        headers: { Authorization: authorizationHeader(getSession()?.accessToken) },
      })
      // Where it isn't served, the SPA fallback answers with index.html.
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
        return []
      }
      return res.json() as Promise<Progress[]>
    },
    enabled: !!seriesId,
    retry: false,
  })

/** Everyone but `userId`, by the id of the episode they are on. */
export function useWatchers(userId: string, seriesId?: string | null) {
  const { data = [] } = useQuery(watchProgressQuery(userId, seriesId ?? ''))
  const watchers = new Map<string, Watcher[]>()
  data
    .filter((w) => w.userId !== userId)
    // By place rather than by id, so few people in one show share a color.
    .map((w, i) => ({ ...w, color: COLORS[i % COLORS.length] }))
    .forEach((w) => watchers.set(w.episodeId, [...(watchers.get(w.episodeId) ?? []), w]))
  return watchers
}
