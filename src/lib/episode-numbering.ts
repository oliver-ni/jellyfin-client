import type { BaseItemDto } from '@/api/gen/types.gen'
import type { Series } from '@/sonarr/api'
import continuousAnime from './continuous-anime.json'

const candidates = new Set(continuousAnime.tvdbIds)
export const EPISODE_PAGE_SIZE = 50

export interface NumberedEpisode {
  item: BaseItemDto
  number: number
}

interface AbsoluteNumbers {
  byTvdb: Map<string, number>
  // A multi-episode file cannot identify one episode on its own.
  byPath: Map<string, { number: number | null; tvdbIds: Set<string> }>
}

const positive = (n: number | null | undefined): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n > 0

/** No genre/length guesses: a community-mapped run with consistent Sonarr numbers only. */
export function absoluteNumbers(series: Series | undefined): AbsoluteNumbers | null {
  if (!series || series.type !== 'anime' || !candidates.has(series.tvdbId)) return null
  const regular = series.episodes.filter((e) => e.season > 0)
  if (new Set(regular.map((e) => e.season)).size < 2) return null
  const numbers = new Map<string, number>()
  const paths: AbsoluteNumbers['byPath'] = new Map()
  // Count every file member, including specials and episodes without usable numbering.
  for (const e of series.episodes) {
    if (!e.hasFile || !e.path) continue
    const number = e.season > 0 && positive(e.absolute) && positive(e.tvdbId) ? e.absolute : null
    const file = paths.get(e.path)
    if (file) {
      file.number = null
      if (positive(e.tvdbId)) file.tvdbIds.add(String(e.tvdbId))
    } else {
      paths.set(e.path, {
        number,
        tvdbIds: new Set(positive(e.tvdbId) ? [String(e.tvdbId)] : []),
      })
    }
  }
  const seen = new Set<number>()
  for (const e of regular) {
    // Unaired episodes may not have a number yet. Library coverage is checked separately.
    if (!positive(e.absolute) || !positive(e.tvdbId)) continue
    if (seen.has(e.absolute) || numbers.has(String(e.tvdbId))) return null
    seen.add(e.absolute)
    numbers.set(String(e.tvdbId), e.absolute)
  }
  return numbers.size ? { byTvdb: numbers, byPath: paths } : null
}

/** Never silently drop library episodes if either server has incomplete/different metadata. */
export function numberEpisodes(
  episodes: readonly BaseItemDto[],
  absolute?: AbsoluteNumbers | null,
  season?: number,
): NumberedEpisode[] | null {
  const result: NumberedEpisode[] = []
  for (const item of episodes) {
    if (absolute && item.LocationType === 'Virtual') continue
    if (absolute && item.ParentIndexNumber === 0) continue
    // Match identity, never season coordinates or a filename parsed out of its full path.
    const id = item.ProviderIds?.Tvdb
    const tvdb = absolute?.byTvdb.get(id ?? '')
    const file = absolute?.byPath.get(item.Path ?? '')
    if (absolute && id && (tvdb === undefined || (file && !file.tvdbIds.has(id)))) return null
    const inlineSpecial =
      !absolute && season !== undefined && season !== 0 && item.ParentIndexNumber === 0
    const number = inlineSpecial
      ? (result.at(-1)?.number ?? 1)
      : absolute
        ? (tvdb ?? file?.number)
        : item.IndexNumber
    if (!positive(number)) return null
    result.push({ item, number })
  }
  return result.sort((a, b) => a.number - b.number)
}

export const episodeRangeStart = (number: number) =>
  Math.floor((number - 1) / EPISODE_PAGE_SIZE) * EPISODE_PAGE_SIZE + 1
