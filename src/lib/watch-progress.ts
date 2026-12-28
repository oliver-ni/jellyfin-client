/**
 * What the server's other users have watched of a show. Jellyfin gives a user only their own progress, so
 * whoever hosts the client may serve everyone's at `/watch-progress/<series id>`, to requests
 * carrying a Jellyfin token that can open the show; without it nobody is shown.
 */

import { queryOptions, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { authorizationHeader, getSession } from './session'

interface Progress {
  userId: string
  name: string
  /** How far into each episode they have played they are, by its id; 100 once they have watched it. */
  episodes: Record<string, number>
}

export interface Watcher {
  userId: string
  name: string
  color: string
  percent: number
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
      // A server from before `episodes` answers with one episode a person; show nobody then.
      return ((await res.json()) as Partial<Progress>[]).filter((p): p is Progress => !!p.episodes)
    },
    enabled: !!seriesId,
    retry: false,
  })

const NOBODY: Progress[] = []

/** Everyone but `userId`, by the id of each episode they have played. */
export function useWatchers(userId: string, seriesId?: string | null) {
  const { data = NOBODY } = useQuery(watchProgressQuery(userId, seriesId ?? ''))
  // Stable, so that rendering a long show's grid again doesn't render its every tile.
  return useMemo(() => {
    const watchers = new Map<string, Watcher[]>()
    data
      .filter((p) => p.userId !== userId)
      .forEach(({ userId, name, episodes }, i) => {
        // By place rather than by id, so few people in one show share a color.
        const color = COLORS[i % COLORS.length]
        for (const [id, percent] of Object.entries(episodes)) {
          const people = watchers.get(id) ?? []
          people.push({ userId, name, color, percent })
          watchers.set(id, people)
        }
      })
    return watchers
  }, [data, userId])
}
