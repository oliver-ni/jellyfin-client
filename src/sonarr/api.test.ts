import { describe, expect, it } from 'vitest'
import { holdup, type Episode, type Series } from './api'

const NOW = new Date('2026-12-27T00:00:00Z')
const AIRED = '2026-12-20T00:00:00Z'
const UNAIRED = '2027-01-02T12:00:00Z'

const episode = (season: number, number: number, over: Partial<Episode> = {}): Episode => ({
  id: season * 100 + number,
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

  it('sums up the searches that covered a missing episode', () => {
    const s = series([here, episode(1, 2), episode(2, 1)])
    const rejected = { title: 'a', rejections: ['WEBDL-720p is not wanted in profile'] }
    const search = (episodes: number[], releases = [rejected]) => ({
      at: AIRED,
      episodes,
      releases,
    })
    const all = { S01: search([101, 102]), 'S01E01 (1)': search([101]), S02: search([201], []) }
    expect(holdup([1, 2], s, null, all, NOW)).toMatchObject({
      text: '1 torrent found, rejected',
      searches: [{ name: 'Season 1' }, { name: 'Season 2' }],
    })
    expect(holdup([2], s, null, all, NOW)).toEqual({ text: 'No torrents found' })
    const more = { S01: search([102], [rejected, { title: 'b', rejections: [] }]) }
    expect(holdup([1], s, null, more, NOW).text).toBe('2 torrents found, 1 accepted')
    expect(holdup([1], s, null, {}, NOW).text).toBe('Not searched yet')
  })

  it('keeps what the searches found while a release downloads', () => {
    const s = series([episode(1, 1, { queue: 'downloading' })])
    const releases = [{ title: 'a', rejections: [] }]
    expect(holdup([1], s, null, { S01: { at: AIRED, episodes: [101], releases } }, NOW)).toEqual({
      text: 'Downloading',
      group: 'downloading',
      searches: [{ at: AIRED, episodes: [101], name: 'Season 1', releases }],
    })
  })
})
