import type { BaseItemDto } from '@/api/gen/types.gen'
import type { Episode, Series } from '@/arr/api'
import continuousAnime from './continuous-anime.json'

const candidates = new Set(continuousAnime.tvdbIds)
export const isContinuousAnime = (tvdbId: number) => candidates.has(tvdbId)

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

/** What an episode is called: its absolute number where the show has them, else its number in its season. */
export const episodeNumber = (item: BaseItemDto, absolute: Map<string, number> | null) =>
  absolute?.get(item.ProviderIds?.Tvdb ?? '') ?? item.IndexNumber
