import { describe, expect, it } from 'vitest'
import { holdup, type Episode, type Series } from './api'

const NOW = new Date('2026-12-27T00:00:00Z')
const AIRED = '2026-12-20T00:00:00Z'
const UNAIRED = '2027-01-02T12:00:00Z'

const episode = (season: number, number: number, over: Partial<Episode> = {}): Episode => ({
  tvdbId: null,
  season,
  number,
  absolute: null,
  hasFile: false,
  fileId: null,
  monitored: true,
  airDate: AIRED,
  lastSearch: null,
  queue: null,
  ...over,
})

const series = (episodes: Episode[], unmonitored: number[] = []): Series => ({
  tvdbId: 1,
  type: 'anime',
  monitored: true,
  seasons: [1, 2].map((number) => ({ number, monitored: !unmonitored.includes(number) })),
  episodes,
})

const here = episode(1, 1, { hasFile: true, fileId: 1 })
const unaired = episode(1, 3, { airDate: UNAIRED })

describe('holdup', () => {
  it('is upcoming when every aired episode is here', () => {
    expect(holdup([1], series([here, unaired]), null, NOW)).toEqual({
      text: 'Next episode Jan 2, 2027',
      group: 'upcoming',
    })
  })

  it('is not upcoming while Jellyfin lacks an episode Sonarr has', () => {
    const s = series([here, unaired])
    expect(holdup([1], s, new Map(), NOW)).toEqual({ text: 'In Sonarr, not in Jellyfin yet' })
    expect(holdup([1], s, new Map([[1, 1]]), NOW).group).toBe('upcoming')
  })

  it('counts episodes combined in one file once, as Jellyfin does', () => {
    const combined = series([here, episode(1, 2, { hasFile: true, fileId: 1 }), unaired])
    expect(holdup([1], combined, new Map([[1, 1]]), NOW).group).toBe('upcoming')
    const separate = series([here, episode(1, 2, { hasFile: true, fileId: 2 }), unaired])
    expect(holdup([1], separate, new Map([[1, 1]]), NOW).group).toBeUndefined()
  })

  it('is upcoming when nothing has aired or has a date', () => {
    const s = series([episode(1, 1, { airDate: null })])
    expect(holdup([1], s, null, NOW)).toEqual({ text: 'Not aired yet', group: 'upcoming' })
  })

  it('is not upcoming while an aired episode is missing', () => {
    const s = series([here, episode(1, 2), unaired])
    expect(holdup([1], s, null, NOW)).toEqual({ text: 'Not searched yet' })
  })

  it('is not upcoming while an unmonitored requested season is missing aired episodes', () => {
    const s = series([episode(1, 1), episode(2, 1, { airDate: UNAIRED })], [1])
    expect(holdup([1, 2], s, null, NOW).group).toBeUndefined()
  })

  it('ignores seasons that were not requested', () => {
    const s = series([here, unaired, episode(2, 1)])
    expect(holdup([1], s, null, NOW).group).toBe('upcoming')
  })

  it('is downloading while Sonarr fetches a release', () => {
    const s = series([here, episode(1, 2, { queue: 'downloading' })])
    expect(holdup([1], s, null, NOW).group).toBe('downloading')
  })
})
