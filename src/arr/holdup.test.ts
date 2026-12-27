import { describe, expect, it } from 'vitest'
import type { Episode, QueueItem, Series } from './api'
import { holdup } from './holdup'

const NOW = new Date('2026-12-27T00:00:00Z')
const AIRED = '2026-12-20T00:00:00Z'
const UNAIRED = '2027-01-02T12:00:00Z'

const episode = (seasonNumber: number, episodeNumber: number, over: Partial<Episode> = {}) => ({
  id: seasonNumber * 100 + episodeNumber,
  seriesId: 1,
  tvdbId: 0,
  seasonNumber,
  episodeNumber,
  title: '',
  hasFile: false,
  episodeFileId: 0,
  monitored: true,
  airDateUtc: AIRED,
  ...over,
})

const series = (unmonitored: number[] = []): Series => ({
  id: 1,
  tvdbId: 1,
  tmdbId: 1,
  seriesType: 'anime',
  monitored: true,
  seasons: [1, 2].map((n) => ({ seasonNumber: n, monitored: !unmonitored.includes(n) })),
})

const downloading = (episodeId: number): QueueItem => ({
  id: episodeId,
  episodeId,
  title: 'a',
  size: 1,
  sizeleft: 1,
  status: 'downloading',
  trackedDownloadState: 'downloading',
})

const here = episode(1, 1, { hasFile: true, episodeFileId: 1 })
const unaired = episode(1, 3, { airDateUtc: UNAIRED })

describe('holdup', () => {
  it('is upcoming when every aired episode is here', () => {
    expect(holdup([1], series(), [here, unaired], [], null, {}, NOW)).toEqual({
      text: 'Next episode Jan 2, 2027',
      group: 'upcoming',
    })
  })

  it('is not upcoming while Jellyfin lacks an episode Sonarr has', () => {
    const s = [here, unaired]
    expect(holdup([1], series(), s, [], new Map(), {}, NOW)).toEqual({
      text: 'Downloaded, not in the library yet',
    })
    expect(holdup([1], series(), s, [], new Map([[1, 1]]), {}, NOW).group).toBe('upcoming')
  })

  it('counts episodes combined in one file once, as Jellyfin does', () => {
    const one = new Map([[1, 1]])
    const combined = [here, episode(1, 2, { hasFile: true, episodeFileId: 1 }), unaired]
    expect(holdup([1], series(), combined, [], one, {}, NOW).group).toBe('upcoming')
    const separate = [here, episode(1, 2, { hasFile: true, episodeFileId: 2 }), unaired]
    expect(holdup([1], series(), separate, [], one, {}, NOW).group).toBeUndefined()
  })

  it('is upcoming when nothing has aired or has a date', () => {
    const s = [episode(1, 1, { airDateUtc: undefined })]
    expect(holdup([1], series(), s, [], null, {}, NOW)).toEqual({
      text: 'Not aired yet',
      group: 'upcoming',
    })
  })

  it('is not upcoming while an aired episode is missing', () => {
    const s = [here, episode(1, 2), unaired]
    expect(holdup([1], series(), s, [], null, {}, NOW)).toEqual({ text: 'Not searched yet' })
  })

  it('is not upcoming while an unmonitored requested season is missing aired episodes', () => {
    const s = [episode(1, 1), episode(2, 1, { airDateUtc: UNAIRED })]
    const one = series([1])
    expect(holdup([1, 2], one, s, [], null, {}, NOW).group).toBeUndefined()
  })

  it('ignores seasons that were not requested', () => {
    const s = [here, unaired, episode(2, 1)]
    expect(holdup([1], series(), s, [], null, {}, NOW).group).toBe('upcoming')
  })

  it('is downloading while Sonarr fetches a release', () => {
    const s = [here, episode(1, 2)]
    expect(holdup([1], series(), s, [downloading(102)], null, {}, NOW).group).toBe('downloading')
  })

  it('sums up the searches that covered a missing episode', () => {
    const s = [here, episode(1, 2), episode(2, 1)]
    const rejected = { title: 'a', rejections: ['WEBDL-720p is not wanted in profile'] }
    const search = (episodes: number[], releases = [rejected]) => ({
      at: AIRED,
      episodes,
      releases,
    })
    const all = { S01: search([101, 102]), 'S01E01 (1)': search([101]), S02: search([201], []) }
    expect(holdup([1, 2], series(), s, [], null, all, NOW)).toMatchObject({
      text: '1 torrent found, rejected',
      searches: [{ name: 'Season 1' }, { name: 'Season 2' }],
    })
    expect(holdup([2], series(), s, [], null, all, NOW)).toEqual({ text: 'No torrents found' })
    const more = { S01: search([102], [rejected, { title: 'b', rejections: [] }]) }
    expect(holdup([1], series(), s, [], null, more, NOW).text).toBe('2 torrents found, 1 accepted')
    expect(holdup([1], series(), s, [], null, {}, NOW).text).toBe('Not searched yet')
  })

  it('keeps what the searches found while a release downloads', () => {
    const s = [episode(1, 1)]
    const releases = [{ title: 'a', rejections: [] }]
    const found = { S01: { at: AIRED, episodes: [101], releases } }
    expect(holdup([1], series(), s, [downloading(101)], null, found, NOW)).toEqual({
      text: 'Downloading',
      group: 'downloading',
      searches: [{ at: AIRED, episodes: [101], name: 'Season 1', releases }],
    })
  })
})
