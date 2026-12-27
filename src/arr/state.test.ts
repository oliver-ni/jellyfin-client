import { describe, expect, it } from 'vitest'
import type { Episode, Series } from './api'
import { count, episodeState, leading, untrackedState } from './state'

const NOW = new Date('2026-12-27T00:00:00Z')

const series: Series = {
  id: 1,
  tvdbId: 1,
  tmdbId: 1,
  seriesType: 'anime',
  monitored: true,
  seasons: [
    { seasonNumber: 1, monitored: true },
    { seasonNumber: 2, monitored: false },
  ],
}

const episode = (over: Partial<Episode> = {}): Episode => ({
  id: 7,
  seriesId: 1,
  tvdbId: 0,
  seasonNumber: 1,
  episodeNumber: 1,
  title: '',
  hasFile: false,
  monitored: true,
  airDateUtc: '2026-12-20T00:00:00Z',
  ...over,
})

const queued = [{ id: 1, episodeId: 7, title: 'a', size: 1, sizeleft: 1, status: 'downloading' }]
const state = (over?: Partial<Episode>, queue = queued.slice(0, 0), s = series) =>
  episodeState(episode(over), s, queue, NOW)

describe('episodeState', () => {
  it('puts a file above everything else', () => {
    expect(state({ hasFile: true, monitored: false }, queued)).toBe('here')
  })

  it('is downloading with a queue row of its own', () => {
    expect(state({}, queued)).toBe('downloading')
    expect(state({ id: 8 }, queued)).toBe('missing')
  })

  it('is unmonitored when the episode, its season or the show is not watched', () => {
    expect(state({ monitored: false })).toBe('unmonitored')
    expect(state({ seasonNumber: 2 })).toBe('unmonitored')
    expect(state({}, [], { ...series, monitored: false })).toBe('unmonitored')
  })

  it('is unaired with a later air date or none', () => {
    expect(state({ airDateUtc: '2027-01-02T00:00:00Z' })).toBe('unaired')
    expect(state({ airDateUtc: undefined })).toBe('unaired')
  })
})

describe('untrackedState', () => {
  it('counts the library copy first, then the requests', () => {
    expect(untrackedState(true, ['pending'])).toBe('here')
    expect(untrackedState(false, ['declined', 'pending'])).toBe('requested')
    expect(untrackedState(false, ['declined', 'failed'])).toBe('declined')
    expect(untrackedState(false, [])).toBe('absent')
  })
})

describe('leading', () => {
  it('lets the liveliest state speak for the set', () => {
    expect(leading(count(['here', 'unaired', 'missing', 'here']))).toBe('missing')
    expect(leading(count(['here', 'downloading', 'missing']))).toBe('downloading')
    expect(leading(count([]))).toBeUndefined()
  })
})
