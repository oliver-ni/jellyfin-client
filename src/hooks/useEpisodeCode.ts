import { useQuery } from '@tanstack/react-query'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { absoluteNumbers, isContinuousAnime } from '@/lib/episode-numbering'
import { episodeCode } from '@/lib/format'
import { queries } from '@/lib/queries'
import { useRequiredSession } from '@/lib/session'
import { useSeerrSeries } from '@/seerr/queries'
import { useSonarrSeries } from '@/sonarr/queries'

/** `E1014` for an episode of a show numbered across seasons, otherwise `S22 E9`. */
export function useEpisodeCode(item: BaseItemDto | null | undefined): string | null {
  const { userId } = useRequiredSession()
  const isEpisode = item?.Type === 'Episode'
  // One small list for the whole app, so ordinary shows cost no lookups of their own.
  const shows = useQuery({ ...queries.seriesIds(userId), enabled: isEpisode })
  const show = isEpisode ? shows.data?.Items?.find((s) => s.Id === item.SeriesId) : undefined
  const continuous = isContinuousAnime(Number(show?.ProviderIds?.Tvdb))
  const title = useSeerrSeries((continuous && Number(show?.ProviderIds?.Tmdb)) || null)
  const numbers = absoluteNumbers(useSonarrSeries(title?.sonarrId ?? null))
  if (!item) return null
  const number = item.ParentIndexNumber !== 0 && numbers?.get(item.ProviderIds?.Tvdb ?? '')
  return number ? `E${number}` : episodeCode(item)
}
