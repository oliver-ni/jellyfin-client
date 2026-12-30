import { describe, expect, it } from 'vitest'
import { seriesFor, type Episode, type Series } from './api'
import {
  count,
  downloaded,
  episodeState,
  leading,
  movieStanding,
  open,
  movieDownloads,
  settled,
  showDownloads,
  showStanding,
  untrackedStanding,
  untrackedState,
  type Standing,
  type State,
} from './state'

const NOW = new Date('2026-12-27T00:00:00Z')

const series: Series = {
  id: 1,
  tvdbId: 1,
  tmdbId: 1,
  title: 'Show',
  seriesType: 'anime',
  monitored: true,
  seasons: [
    { seasonNumber: 1, monitored: true },
    { seasonNumber: 2, monitored: false },
  ],
}

const episode = (over: Partial<Episode> = {}): Episode => ({
  id: 7,
  tvdbId: 0,
  seasonNumber: 1,
  episodeNumber: 1,
  title: 'Pilot',
  hasFile: false,
  monitored: true,
  airDateUtc: '2026-12-20T00:00:00Z',
  ...over,
})

const queued = [{ id: 1, episodeId: 7, title: 'a', size: 1, sizeleft: 1 }]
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

describe('showStanding', () => {
  const episodes = [
    episode({ id: 1, hasFile: true }),
    episode({ id: 7 }),
    episode({ id: 8, lastSearchTime: '2026-12-26T00:00:00Z' }),
    episode({ id: 9, airDateUtc: '2027-01-03T00:00:00Z' }),
    episode({ id: 10, seasonNumber: 2 }),
    episode({ id: 11, seasonNumber: 0 }),
  ]
  const search = { at: '2026-12-26T00:00:00Z', releases: [], seriesId: 1, episodeIds: [8] }
  const pack = [...queued, { ...queued[0], id: 2, episodeId: 8 }].map((q) => ({
    ...q,
    downloadId: 'x',
  }))

  it('counts the asked seasons and says what the missing ones are waiting on', () => {
    const s = showStanding(series, episodes, queued, [search], [1], NOW)
    expect(s.counts).toMatchObject({ here: 1, downloading: 1, missing: 1, unaired: 1 })
    expect(s.tracked).toBe(4)
    expect(s.downloads).toEqual(queued)
    expect(s.searches).toEqual([search])
    expect(s.lastSearch).toBe('2026-12-26T00:00:00Z')
    expect(s.nextAir).toBe('2027-01-03T00:00:00Z')
  })

  it('keeps the search that found a download, and drops one for an episode that is here', () => {
    const found = [
      { ...search, episodeIds: [7] },
      { ...search, episodeIds: [1] },
    ]
    expect(showStanding(series, episodes, queued, found, [1], NOW).searches).toEqual([found[0]])
  })

  it('takes every season but the specials when none is named', () => {
    expect(showStanding(series, episodes, [], [], [], NOW).tracked).toBe(5)
  })

  it('counts a season pack as one download', () => {
    expect(showStanding(series, episodes, pack, [], [1], NOW).downloads).toHaveLength(1)
  })
})

describe('movieStanding', () => {
  const movie = {
    id: 3,
    tmdbId: 949,
    title: 'Film',
    monitored: true,
    hasFile: false,
    isAvailable: true,
  }
  const search = { at: '2026-12-26T00:00:00Z', releases: [], movieId: 3 }

  it('is missing with its searches once released, and unaired before', () => {
    const s = movieStanding(movie, [], [search, { ...search, movieId: 4 }])
    expect(leading(s.counts)).toBe('missing')
    expect(s.searches).toEqual([search])
    expect(leading(movieStanding({ ...movie, isAvailable: false }, [], []).counts)).toBe('unaired')
  })

  it('is downloading with its own queue rows', () => {
    const queue = [
      { ...queued[0], episodeId: undefined, movieId: 3 },
      { ...queued[0], id: 2, episodeId: undefined, movieId: 4 },
    ]
    const s = movieStanding(movie, queue, [search])
    expect(leading(s.counts)).toBe('downloading')
    expect(s.downloads).toEqual([queue[0]])
    expect(s.searches).toEqual([search])
  })
})

describe('seriesFor', () => {
  const all = [
    { ...series, id: 1, tvdbId: 278157, tmdbId: 0 },
    { ...series, id: 2, tvdbId: 5, tmdbId: 60863 },
  ]

  it('finds a show by its TVDB id, whatever Sonarr has for TMDB', () => {
    expect(seriesFor(all, { tvdbId: 278157, tmdbId: 60863 })?.id).toBe(1)
  })

  it('falls back to the TMDB id for a request without a TVDB id', () => {
    expect(seriesFor(all, { tmdbId: 60863 })?.id).toBe(2)
  })

  it('finds nothing without a match or a list', () => {
    expect(seriesFor(all, { tvdbId: 9, tmdbId: 60863 })).toBeUndefined()
    expect(seriesFor(undefined, { tvdbId: 5, tmdbId: 1 })).toBeUndefined()
  })
})

describe('open', () => {
  const standing = (...states: Parameters<typeof count>[0]) => ({
    counts: count(states),
    tracked: states.length,
    downloads: [],
    searches: [],
  })

  it('is what nobody has asked for, was declined, or Sonarr was told to skip', () => {
    expect(open(untrackedStanding(false, []))).toBe(true)
    expect(open(untrackedStanding(false, ['declined']))).toBe(true)
    expect(open(standing('unmonitored', 'unmonitored'))).toBe(true)
  })

  it('is nothing that is here, wanted or asked for', () => {
    expect(open(untrackedStanding(true, []))).toBe(false)
    expect(open(untrackedStanding(false, ['pending']))).toBe(false)
    expect(open(standing('missing', 'unmonitored'))).toBe(false)
    expect(open(standing('here', 'unmonitored'))).toBe(false)
  })
})

describe('downloaded', () => {
  it('is the share of the downloads that has arrived, and nothing without a size', () => {
    const of = (downloads: typeof queued) => downloaded(downloads)
    expect(of([{ ...queued[0], size: 4, sizeleft: 1 }])).toBe(0.75)
    expect(of([{ ...queued[0], size: 0, sizeleft: 0 }])).toBe(0)
  })
})

describe('settled', () => {
  const now = Date.parse('2026-12-27T00:00:00Z')
  const ask = (status: 'pending' | 'approved' | 'declined', secondsAgo = 3600) => ({
    status,
    seasons: [],
    updatedAt: new Date(now - secondsAgo * 1000).toISOString(),
  })
  const tracked = (state: State, over: Partial<Standing> = {}): Standing => ({
    counts: count([state]),
    tracked: 1,
    downloads: [],
    searches: [],
    ...over,
  })
  const skipped = tracked('unmonitored')
  const wanted = tracked('missing')

  it('is what Sonarr says of what it tracks', () => {
    expect(settled(wanted, false, [ask('pending')], now)).toEqual(wanted)
    expect(settled(skipped, false, [ask('approved')], now)).toEqual(skipped)
  })

  it('is requested while a skipped season waits on an admin', () => {
    expect(leading(settled(skipped, false, [ask('pending')]).counts)).toBe('requested')
    expect(leading(settled(skipped, true, [ask('pending')]).counts)).toBe('requested')
  })

  it('falls to Jellyfin and the requests for what Sonarr has no episodes of', () => {
    const none = { ...wanted, counts: count([]), tracked: 0 }
    expect(leading(settled(none, true, []).counts)).toBe('here')
    expect(leading(settled(undefined, false, [ask('declined')]).counts)).toBe('declined')
  })

  it('is at work from the request to the end of its search', () => {
    const working = (known: Standing | undefined, secondsAgo: number) =>
      settled(known, false, [ask('approved', secondsAgo)], now).working
    const searched = (secondsAgo: number) =>
      tracked('missing', { lastSearch: new Date(now - secondsAgo * 1000).toISOString() })
    expect(working(undefined, 2)).toBe('Requested')
    expect(working(wanted, 2)).toBe('Searching')
    expect(working(searched(90), 60)).toBe('Searching')
    expect(working(searched(5), 60)).toBe('Searching')
    expect(working(searched(30), 60)).toBeUndefined()
    expect(working(wanted, 3600)).toBeUndefined()
    expect(settled(undefined, false, [ask('pending', 2)], now).working).toBeUndefined()
  })

  it('is being added while only the library lacks it', () => {
    const working = (inLibrary: boolean) =>
      settled(tracked('here'), inLibrary, [ask('approved')], now).working
    expect(working(false)).toBe('Adding to library')
    expect(working(true)).toBeUndefined()
  })
})

describe('showDownloads', () => {
  const all = [1, 2, 3].map((n) => episode({ id: n, episodeNumber: n, title: `Ep ${n}` }))
  const row = (episodeId: number, downloadId: string, seriesId = 1) => ({
    id: episodeId,
    seriesId,
    episodeId,
    downloadId,
    title: 'release',
    size: 2,
    sizeleft: 1,
  })
  const parts = (...rows: ReturnType<typeof row>[]) =>
    showDownloads(series, all, rows).map((d) => [d.part, d.detail])

  it('names an episode, a run of them and a whole season', () => {
    expect(parts(row(2, 'a'))).toEqual([['S1 E2', 'Ep 2']])
    expect(parts(row(1, 'a'), row(2, 'a'))).toEqual([['S1 E1–2', '2 episodes']])
    expect(parts(row(1, 'a'), row(2, 'a'), row(3, 'a'))).toEqual([['Season 1', '3 episodes']])
  })

  it('gives each release a row and leaves other shows out', () => {
    expect(parts(row(1, 'a'), row(2, 'b'), row(3, 'c', 9))).toHaveLength(2)
  })
})

it('names a film by its title', () => {
  const film = {
    id: 4,
    tmdbId: 1,
    title: 'Heat',
    monitored: true,
    hasFile: false,
    isAvailable: true,
  }
  const item = { id: 1, movieId: 4, title: 'release', size: 1, sizeleft: 1 }
  expect(movieDownloads([film], [item, { ...item, id: 2, movieId: 9 }])).toEqual([
    { item, title: 'Heat' },
  ])
})
