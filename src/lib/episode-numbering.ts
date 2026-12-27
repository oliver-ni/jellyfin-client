import type { BaseItemDto } from '@/api/gen/types.gen'
import type { Episode, Series } from '@/arr/api'
import continuousAnime from './continuous-anime.json'

const candidates = new Set(continuousAnime.tvdbIds)
export const isContinuousAnime = (tvdbId: number) => candidates.has(tvdbId)

export const EPISODE_PAGE_SIZE = 50

export interface NumberedEpisode {
  item: BaseItemDto
  number: number
}

const positive = (n: number | null | undefined): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n > 0

/** No genre/length guesses: a community-mapped run with consistent Sonarr numbers only. */
export function absoluteNumbers(
  show: { series: Series; episodes: Episode[] } | undefined,
): Map<string, number> | null {
  if (!show || show.series.seriesType !== 'anime' || !isContinuousAnime(show.series.tvdbId)) {
    return null
  }
  const regular = show.episodes.filter((e) => e.seasonNumber > 0)
  if (new Set(regular.map((e) => e.seasonNumber)).size < 2) return null
  const numbers = new Map<string, number>()
  const seen = new Set<number>()
  for (const e of regular) {
    // Unaired episodes may not have a number yet. Library coverage is checked separately.
    const absolute = e.absoluteEpisodeNumber
    if (!positive(absolute) || !positive(e.tvdbId)) continue
    if (seen.has(absolute) || numbers.has(String(e.tvdbId))) return null
    seen.add(absolute)
    numbers.set(String(e.tvdbId), absolute)
  }
  return numbers.size ? numbers : null
}

/** Never silently drop library episodes if either server has incomplete/different metadata. */
export function numberEpisodes(
  episodes: readonly BaseItemDto[],
  absolute?: Map<string, number> | null,
  season?: number,
): NumberedEpisode[] | null {
  const result: NumberedEpisode[] = []
  const coordinates = new Set<string>()
  for (const item of episodes) {
    if (absolute && item.LocationType === 'Virtual') continue
    if (absolute && item.ParentIndexNumber === 0) continue
    // Tile selection is URL-backed and cannot identify an episode without its season.
    if (item.ParentIndexNumber == null) return null
    // TMDB/DVD and TVDB can give different episodes the same season/episode coordinates.
    const inlineSpecial =
      !absolute && season !== undefined && season !== 0 && item.ParentIndexNumber === 0
    const number = inlineSpecial
      ? (result.at(-1)?.number ?? 1)
      : absolute
        ? absolute.get(item.ProviderIds?.Tvdb ?? '')
        : item.IndexNumber
    if (!positive(number)) return null
    // URL selection is S/E-based, so two versions at the same coordinates are ambiguous.
    const coordinate = `${item.ParentIndexNumber}:${item.IndexNumber}`
    if (coordinates.has(coordinate)) return null
    coordinates.add(coordinate)
    result.push({ item, number })
  }
  return result.sort((a, b) => a.number - b.number)
}

export const episodeRangeStart = (number: number) =>
  Math.floor((number - 1) / EPISODE_PAGE_SIZE) * EPISODE_PAGE_SIZE + 1
