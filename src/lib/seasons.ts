import type { BaseItemDto } from '@/api/gen/types.gen'
import type { useStandings } from '@/arr/queries'
import { leading, type Standing } from '@/arr/state'
import type { TvDetails } from '@/seerr/api'

/**
 * One of a series' seasons: Jellyfin's `item` when the library has it, TMDB's `episodeCount` and
 * where it stands when Seerr is connected.
 */
export interface SeasonEntry {
  number: number
  name: string
  item?: BaseItemDto
  episodeCount?: number
  standing?: Standing
  /** How many episodes Sonarr has of a season being fetched, which the library is to catch up to. */
  expected?: number
}

/** Seerr can see the last episodes in the library, and finish the request, before this page has. */
const beingAdded = (r: TvDetails['requests'][number]) =>
  r.status === 'approved' ||
  (r.status === 'completed' && Date.now() - Date.parse(r.updatedAt) < 60_000)

/** The library's seasons and the ones TMDB lists besides, specials last. */
export function seasonEntries(
  library: readonly BaseItemDto[],
  title: TvDetails | null,
  standings: ReturnType<typeof useStandings>,
): SeasonEntry[] {
  const items = new Map(library.map((item) => [item.IndexNumber ?? 0, item]))
  const listed = new Map(title?.seasons.map((s) => [s.number, s]))
  return [...new Set([...items.keys(), ...listed.keys()])]
    .sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b))
    .map((number) => {
      const item = items.get(number)
      const standing = title ? standings?.(title, item !== undefined, [number]) : undefined
      const fetching = title?.requests.some((r) => r.seasons.includes(number) && beingAdded(r))
      const expected = fetching ? standing?.counts.here : undefined
      return {
        number,
        name: item?.Name ?? listed.get(number)?.name ?? `Season ${number}`,
        item,
        episodeCount: listed.get(number)?.episodeCount,
        standing:
          standing &&
          leading(standing.counts) === 'here' &&
          catchUp(expected, item?.ChildCount ?? 0)
            ? { ...standing, working: 'Adding to library' }
            : standing,
        expected,
      }
    })
}

/** How often to look for episodes the library lacks: often while Sonarr has more than `count`. */
export const catchUp = (expected: number | undefined, count: number) =>
  (expected ?? 0) > count && 5_000

const unplayed = (item: BaseItemDto) => item.UserData?.UnplayedItemCount ?? 0

export const defaultSeason = (entries: SeasonEntry[], number: number | undefined) =>
  entries.find((e) => e.number === number) ??
  entries.find((e) => e.item && unplayed(e.item) > 0) ??
  entries[0]
