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

const here = episode(1, 1, { hasFile: true })
const unaired = episode(1, 3, { airDate: UNAIRED })

describe('holdup', () => {
  it('is upcoming when every aired episode is here', () => {
    expect(holdup([1], series([here, unaired]), null, {}, NOW)).toEqual({
      text: 'Next episode Jan 2, 2027',
      group: 'upcoming',
    })
  })

  it('is not upcoming while Jellyfin lacks an episode Sonarr has', () => {
    const s = series([here, unaired])
    expect(holdup([1], s, new Map(), {}, NOW)).toEqual({
      text: 'Downloaded, not in the library yet',
    })
    expect(holdup([1], s, new Map([[1, 1]]), {}, NOW).group).toBe('upcoming')
  })

  it('is upcoming when nothing has aired or has a date', () => {
    const s = series([episode(1, 1, { airDate: null })])
    expect(holdup([1], s, null, {}, NOW)).toEqual({ text: 'Not aired yet', group: 'upcoming' })
  })

  it('is not upcoming while an aired episode is missing', () => {
    const s = series([here, episode(1, 2), unaired])
    expect(holdup([1], s, null, {}, NOW)).toEqual({ text: 'Not searched yet' })
  })

  it('is not upcoming while an unmonitored requested season is missing aired episodes', () => {
    const s = series([episode(1, 1), episode(2, 1, { airDate: UNAIRED })], [1])
    expect(holdup([1, 2], s, null, {}, NOW).group).toBeUndefined()
  })

  it('ignores seasons that were not requested', () => {
    const s = series([here, unaired, episode(2, 1)])
    expect(holdup([1], s, null, {}, NOW).group).toBe('upcoming')
  })

  it('is downloading while Sonarr fetches a release', () => {
    const s = series([here, episode(1, 2, { queue: 'downloading' })])
    expect(holdup([1], s, null, {}, NOW).group).toBe('downloading')
  })

  it('says why the last search took nothing, once when the seasons share it', () => {
    const s = series([episode(1, 1), episode(2, 1)])
    const search = (reason: string | null) => ({ at: AIRED, reason })
    const message = 'WEBDL-720p is not wanted in profile (4 releases)'
    const low = search(message)
    const none = search('No copies found')
    const text = 'No suitable copies found'
    expect(holdup([1, 2], s, null, { 1: low, 2: low }, NOW)).toEqual({ text, details: message })
    expect(holdup([1, 2], s, null, { 1: low, 2: none }, NOW)).toEqual({
      text,
      details: `Season 1: ${message}\nSeason 2: No copies found`,
    })
    expect(holdup([1, 2], s, null, { 1: none, 2: none }, NOW)).toEqual({ text: 'No copies found' })
    expect(holdup([1], s, null, { 1: search(null) }, NOW).text).toBe('Not searched yet')
  })
})
