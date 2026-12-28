import { describe, expect, it } from 'vitest'
import type { Episode, Series } from '@/arr/api'
import { absoluteNumbers, episodeNumber } from './episode-numbering'

function series(tvdbId = 72454): { series: Series; episodes: Episode[] } {
  return {
    series: {
      id: 1,
      tvdbId,
      tmdbId: 0,
      title: '',
      seriesType: 'anime',
      monitored: true,
      seasons: [],
    },
    episodes: [
      { tvdbId: 101, seasonNumber: 1, absoluteEpisodeNumber: 1 },
      { tvdbId: 1215, seasonNumber: 34, absoluteEpisodeNumber: 1215 },
      { tvdbId: 1222, seasonNumber: 35, absoluteEpisodeNumber: 1222 },
      { tvdbId: 999, seasonNumber: 0 },
    ].map((e, id) => ({ id, episodeNumber: 1, title: '', hasFile: true, monitored: true, ...e })),
  }
}

describe('continuous anime numbering', () => {
  it('joins Conan by TVDB episode id, never by its place in the season', () => {
    const numbers = absoluteNumbers(series())
    const late = { ParentIndexNumber: 34, IndexNumber: 29, ProviderIds: { Tvdb: '1215' } }
    expect(episodeNumber(late, numbers)).toBe(1215)
    // In Jellyfin's alternate order S1E1 can be a later TVDB episode, not Sonarr's S1E1.
    expect(episodeNumber({ ...late, ParentIndexNumber: 1, IndexNumber: 1 }, numbers)).toBe(1215)
  })

  it('keeps the number in the season without an absolute one', () => {
    const special = { ParentIndexNumber: 0, IndexNumber: 3, ProviderIds: { Tvdb: '999' } }
    expect(episodeNumber(special, absoluteNumbers(series()))).toBe(3)
    expect(episodeNumber({ ParentIndexNumber: 1, IndexNumber: 9 }, null)).toBe(9)
  })

  it('recognizes single-run Aikatsu and Aikatsu Stars mappings', () => {
    expect(absoluteNumbers(series(263310))).not.toBeNull()
    expect(absoluteNumbers(series(309143))).not.toBeNull()
  })

  it('does not infer absolute numbering for seasonal anime or non-anime', () => {
    expect(absoluteNumbers(series(305074))).toBeNull() // My Hero Academia: distinct AniDB runs
    expect(
      absoluteNumbers({ ...series(), series: { ...series().series, seriesType: 'standard' } }),
    ).toBeNull()
    expect(absoluteNumbers(undefined)).toBeNull()
  })

  it('rejects duplicate numbers instead of guessing a reset or offset', () => {
    const s = series()
    s.episodes[1].absoluteEpisodeNumber = 1
    expect(absoluteNumbers(s)).toBeNull()
  })

  it('does not let an unnumbered future episode hide known library episodes', () => {
    const s = series()
    s.episodes[2].absoluteEpisodeNumber = undefined
    expect(absoluteNumbers(s)?.get('1215')).toBe(1215)
  })
})
