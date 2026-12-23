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
      { tvdbId: 101, season: 1, number: 1, absolute: 1 },
      { tvdbId: 1215, season: 34, number: 29, absolute: 1215 },
      { tvdbId: 1222, season: 35, number: 1, absolute: 1222 },
      { tvdbId: 999, season: 0, number: 1, absolute: null },
    ].map((e) => ({
      ...e,
      hasFile: true,
      path: null,
      monitored: true,
      airDate: null,
      lastSearch: null,
      queue: null,
    })),
  }
}

describe('continuous anime numbering', () => {
  it('joins Conan by TVDB episode id, never by library position or filename', () => {
    const numbers = absoluteNumbers(series())
    expect(numbers?.byTvdb.get('1215')).toBe(1215)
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
    expect(absoluteNumbers(s)?.byTvdb.get('1215')).toBe(1215)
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

  it('matches the exact Sonarr file when Jellyfin has no TVDB episode id', () => {
    const s = series()
    s.episodes[1].path = '/media/Conan/S34/episode29.mkv'
    expect(
      numberEpisodes(
        [{ ParentIndexNumber: 1, IndexNumber: 1, Path: s.episodes[1].path }],
        absoluteNumbers(s),
      )?.[0].number,
    ).toBe(1215)
  })

  it('does not match the same filename in a different directory', () => {
    const s = series()
    s.episodes[1].path = '/media/Conan/S34/episode29.mkv'
    expect(
      numberEpisodes(
        [{ ParentIndexNumber: 34, IndexNumber: 29, Path: '/elsewhere/episode29.mkv' }],
        absoluteNumbers(s),
      ),
    ).toBeNull()
  })

  it.each(['101', 'unknown'])(
    'falls back when TVDB id %s conflicts with the file match',
    (tvdb) => {
      const s = series()
      s.episodes[1].path = '/media/Conan/S34/episode29.mkv'
      expect(
        numberEpisodes(
          [
            {
              ParentIndexNumber: 34,
              IndexNumber: 29,
              ProviderIds: { Tvdb: tvdb },
              Path: s.episodes[1].path,
            },
          ],
          absoluteNumbers(s),
        ),
      ).toBeNull()
    },
  )

  it('never uses an ambiguous multi-episode file without a matching TVDB id', () => {
    const s = series()
    s.episodes[0].path = s.episodes[1].path = '/media/combined.mkv'
    const numbers = absoluteNumbers(s)
    expect(
      numberEpisodes([{ ParentIndexNumber: 1, Path: '/media/combined.mkv' }], numbers),
    ).toBeNull()
    expect(
      numberEpisodes(
        [{ ParentIndexNumber: 1, Path: '/media/combined.mkv', ProviderIds: { Tvdb: '1215' } }],
        numbers,
      )?.[0].number,
    ).toBe(1215)
  })

  it('does not use a file Sonarr says it no longer has', () => {
    const s = series()
    s.episodes[1].path = '/media/Conan/S34/episode29.mkv'
    s.episodes[1].hasFile = false
    expect(
      numberEpisodes(
        [{ ParentIndexNumber: 34, IndexNumber: 29, Path: s.episodes[1].path }],
        absoluteNumbers(s),
      ),
    ).toBeNull()
  })

  it.each(['absolute', 'tvdbId'] as const)(
    'counts shared-file members with missing %s',
    (field) => {
      const s = series()
      s.episodes[0].path = s.episodes[1].path = '/media/combined.mkv'
      s.episodes[1][field] = null
      expect(
        numberEpisodes([{ ParentIndexNumber: 1, Path: '/media/combined.mkv' }], absoluteNumbers(s)),
      ).toBeNull()
    },
  )

  it('counts a special sharing a regular episode file as ambiguous', () => {
    const s = series()
    s.episodes[0].path = s.episodes[3].path = '/media/combined.mkv'
    expect(
      numberEpisodes([{ ParentIndexNumber: 1, Path: '/media/combined.mkv' }], absoluteNumbers(s)),
    ).toBeNull()
  })

  it.each(['special', 'unnumbered'])(
    'keeps identity checks for a file shared with a %s',
    (kind) => {
      const s = series()
      const other = kind === 'special' ? s.episodes[3] : s.episodes[1]
      s.episodes[0].path = other.path = '/media/combined.mkv'
      other.absolute = null
      expect(
        numberEpisodes(
          [{ ParentIndexNumber: 1, Path: '/media/combined.mkv', ProviderIds: { Tvdb: '1222' } }],
          absoluteNumbers(s),
        ),
      ).toBeNull()
    },
  )

  it('keeps ordinary seasonal numbering and specials intact', () => {
    expect(numberEpisodes([{ ParentIndexNumber: 0, IndexNumber: 3 }])?.[0].number).toBe(3)
    expect(numberEpisodes([{ ParentIndexNumber: 1 }])).toBeNull()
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
