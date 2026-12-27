import { describe, expect, it } from 'vitest'
import type { Episode, Series } from '@/arr/api'
import { absoluteNumbers, episodeRangeStart, numberEpisodes } from './episode-numbering'

function series(tvdbId = 72454): { series: Series; episodes: Episode[] } {
  return {
    series: { id: 1, tvdbId, tmdbId: 0, seriesType: 'anime', monitored: true, seasons: [] },
    episodes: [
      { tvdbId: 101, seasonNumber: 1, episodeNumber: 1, absoluteEpisodeNumber: 1 },
      { tvdbId: 1215, seasonNumber: 34, episodeNumber: 29, absoluteEpisodeNumber: 1215 },
      { tvdbId: 1222, seasonNumber: 35, episodeNumber: 1, absoluteEpisodeNumber: 1222 },
      { tvdbId: 999, seasonNumber: 0, episodeNumber: 1 },
    ].map((e, id) => ({
      id,
      seriesId: 1,
      title: '',
      hasFile: true,
      episodeFileId: 0,
      monitored: true,
      ...e,
    })),
  }
}

describe('continuous anime numbering', () => {
  it('joins Conan by TVDB episode id, never by library position or filename', () => {
    const numbers = absoluteNumbers(series())
    expect(numbers?.get('1215')).toBe(1215)
    const numbered = numberEpisodes(
      [
        { Id: 'late', ParentIndexNumber: 35, IndexNumber: 1, ProviderIds: { Tvdb: '1222' } },
        { Id: 'special', ParentIndexNumber: 0, IndexNumber: 1 },
        { Id: 'earlier', ParentIndexNumber: 34, IndexNumber: 29, ProviderIds: { Tvdb: '1215' } },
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
    expect(
      numberEpisodes([{ ParentIndexNumber: 35, IndexNumber: 1 }], absoluteNumbers(s)),
    ).toBeNull()
  })

  it('falls back rather than dropping an unmatched library episode', () => {
    expect(
      numberEpisodes([{ ParentIndexNumber: 2, IndexNumber: 99 }], absoluteNumbers(series())),
    ).toBeNull()
  })

  it('does not confuse matching coordinates from different metadata orders', () => {
    const numbers = absoluteNumbers(series())
    // In Jellyfin's alternate order S1E1 is a later TVDB episode, not Sonarr's S1E1.
    expect(
      numberEpisodes(
        [{ ParentIndexNumber: 1, IndexNumber: 1, ProviderIds: { Tvdb: '1215' } }],
        numbers,
      )?.[0].number,
    ).toBe(1215)
    expect(numberEpisodes([{ ParentIndexNumber: 1, IndexNumber: 1 }], numbers)).toBeNull()
    expect(
      numberEpisodes(
        [{ ParentIndexNumber: 1, IndexNumber: 1, ProviderIds: { Tvdb: 'unknown' } }],
        numbers,
      ),
    ).toBeNull()
  })

  it('keeps ordinary seasonal numbering and specials intact', () => {
    expect(numberEpisodes([{ ParentIndexNumber: 0, IndexNumber: 3 }])?.[0].number).toBe(3)
    expect(numberEpisodes([{ ParentIndexNumber: 1 }])).toBeNull()
  })

  it('falls back for duplicate season/episode coordinates instead of opening the wrong version', () => {
    expect(
      numberEpisodes(
        [
          { Id: 'first-version', ParentIndexNumber: 1, IndexNumber: 1 },
          { Id: 'second-version', ParentIndexNumber: 1, IndexNumber: 1 },
        ],
        null,
        1,
      ),
    ).toBeNull()
  })

  it('allows an inline special and a regular episode to share an index', () => {
    expect(
      numberEpisodes(
        [
          { Id: 'regular', ParentIndexNumber: 1, IndexNumber: 1 },
          { Id: 'special', ParentIndexNumber: 0, IndexNumber: 1 },
        ],
        null,
        1,
      )?.map((e) => e.item.Id),
    ).toEqual(['regular', 'special'])
  })

  it('keeps episodes without season coordinates in the ordinary list fallback', () => {
    const unnumbered = { Id: 'no-season', IndexNumber: 1, ProviderIds: { Tvdb: '101' } }
    expect(numberEpisodes([unnumbered], null, 1)).toBeNull()
    expect(numberEpisodes([unnumbered], absoluteNumbers(series()))).toBeNull()
  })

  it('keeps inline specials in aired order on their surrounding seasonal page', () => {
    const numbered = numberEpisodes(
      [
        { Id: 'regular50', ParentIndexNumber: 1, IndexNumber: 50 },
        { Id: 'special', ParentIndexNumber: 0, IndexNumber: 1 },
        { Id: 'regular51', ParentIndexNumber: 1, IndexNumber: 51 },
      ],
      null,
      1,
    )
    expect(numbered?.map((e) => [e.item.Id, episodeRangeStart(e.number)])).toEqual([
      ['regular50', 1],
      ['special', 1],
      ['regular51', 51],
    ])
  })

  it('never offers missing virtual episodes as jump targets', () => {
    const numbered = numberEpisodes(
      [
        {
          Id: 'missing',
          LocationType: 'Virtual',
          ParentIndexNumber: 1,
          IndexNumber: 1,
          ProviderIds: { Tvdb: '101' },
        },
        {
          Id: 'present',
          LocationType: 'FileSystem',
          ParentIndexNumber: 34,
          IndexNumber: 29,
          ProviderIds: { Tvdb: '1215' },
        },
      ],
      absoluteNumbers(series()),
    )
    expect(numbered?.map((e) => e.item.Id)).toEqual(['present'])
  })

  it('uses stable number ranges despite gaps in the library', () => {
    expect([1, 50, 51, 1200, 1215, 1222].map(episodeRangeStart)).toEqual([
      1, 1, 51, 1151, 1201, 1201,
    ])
  })

  it("preserves virtual episodes returned by the user's seasonal display preference", () => {
    expect(
      numberEpisodes(
        [{ Id: 'missing', LocationType: 'Virtual', ParentIndexNumber: 1, IndexNumber: 9 }],
        null,
        1,
      )?.[0].item.Id,
    ).toBe('missing')
  })
})
