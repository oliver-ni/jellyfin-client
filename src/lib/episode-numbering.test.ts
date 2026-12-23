import { describe, expect, it } from 'vitest'
import type { Series } from '@/sonarr/api'
import { absoluteNumbers, episodeRangeStart, numberEpisodes } from './episode-numbering'

function series(tvdbId = 72454): Series {
  return {
    tvdbId,
    type: 'anime',
    monitored: true,
    seasons: [],
    episodes: [
      { season: 1, number: 1, absolute: 1 },
      { season: 34, number: 29, absolute: 1215 },
      { season: 35, number: 1, absolute: 1222 },
      { season: 0, number: 1, absolute: null },
    ].map((e) => ({
      ...e,
      hasFile: true,
      monitored: true,
      airDate: null,
      lastSearch: null,
      queue: null,
    })),
  }
}

describe('continuous anime numbering', () => {
  it('joins Conan by season/episode, never by library position or filename', () => {
    const numbers = absoluteNumbers(series())
    expect(numbers?.get('34:29')).toBe(1215)
    const numbered = numberEpisodes(
      [
        { Id: 'late', ParentIndexNumber: 35, IndexNumber: 1 },
        { Id: 'special', ParentIndexNumber: 0, IndexNumber: 1 },
        { Id: 'earlier', ParentIndexNumber: 34, IndexNumber: 29 },
      ],
      numbers,
    )
    expect(numbered?.map((e) => [e.item.Id, e.number])).toEqual([
      ['earlier', 1215],
      ['late', 1222],
    ])
    expect(numbered?.[0].item.IndexNumber).toBe(29)
  })

  it('recognizes single-run Aikatsu and Aikatsu Stars mappings', () => {
    expect(absoluteNumbers(series(263310))).not.toBeNull()
    expect(absoluteNumbers(series(309143))).not.toBeNull()
  })

  it('does not infer absolute numbering for seasonal anime or non-anime', () => {
    expect(absoluteNumbers(series(305074))).toBeNull() // My Hero Academia: distinct AniDB runs
    expect(absoluteNumbers({ ...series(), type: 'standard' })).toBeNull()
    expect(absoluteNumbers(undefined)).toBeNull()
  })

  it('rejects duplicate numbers instead of guessing a reset or offset', () => {
    const s = series()
    s.episodes[1].absolute = 1
    expect(absoluteNumbers(s)).toBeNull()
  })

  it('does not let an unnumbered future episode hide known library episodes', () => {
    const s = series()
    s.episodes[2].absolute = null
    expect(absoluteNumbers(s)?.get('34:29')).toBe(1215)
    expect(
      numberEpisodes([{ ParentIndexNumber: 35, IndexNumber: 1 }], absoluteNumbers(s)),
    ).toBeNull()
  })

  it('falls back rather than dropping an unmatched library episode', () => {
    expect(
      numberEpisodes([{ ParentIndexNumber: 2, IndexNumber: 99 }], absoluteNumbers(series())),
    ).toBeNull()
  })

  it('keeps ordinary seasonal numbering and specials intact', () => {
    expect(numberEpisodes([{ ParentIndexNumber: 0, IndexNumber: 3 }])?.[0].number).toBe(3)
    expect(numberEpisodes([{ ParentIndexNumber: 1 }])).toBeNull()
  })

  it('uses stable number ranges despite gaps in the library', () => {
    expect([1, 50, 51, 1200, 1215, 1222].map(episodeRangeStart)).toEqual([
      1, 1, 51, 1151, 1201, 1201,
    ])
  })
})
