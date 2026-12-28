import { describe, expect, it } from 'vitest'
import type { Episode, MediaFile } from './api'
import { movieSource, showSources } from './sources'

const file = (over: Partial<MediaFile> = {}): MediaFile => ({
  id: 4,
  relativePath: 'Season 1/Show - S01E01 - Pilot Bluray-1080p.mkv',
  releaseGroup: 'Subs',
  quality: { quality: { name: 'Bluray-1080p' } },
  ...over,
})

const episode = (over: Partial<Episode> = {}): Episode => ({
  id: 7,
  tvdbId: 0,
  seasonNumber: 1,
  episodeNumber: 1,
  title: 'Pilot',
  hasFile: true,
  monitored: true,
  episodeFile: file(),
  ...over,
})

describe('showSources', () => {
  const imported = { sourceTitle: '[Subs] Show - 01', data: { fileId: '4' } }
  const name = (e: Episode, imports = [imported]) => showSources([e], imports)[0].episodes[0].name

  it('names the release, else the file as it was imported, else as it is now', () => {
    expect(name(episode({ episodeFile: file({ sceneName: 'Show.S01E01-GRP' }) }))).toBe(
      'Show.S01E01-GRP',
    )
    expect(name(episode())).toBe('[Subs] Show - 01')
    expect(name(episode({ episodeFile: file({ id: 5 }) }))).toBe(
      'Show - S01E01 - Pilot Bluray-1080p',
    )
  })

  it('orders seasons and episodes with specials last, leaving out missing episodes', () => {
    const at = (seasonNumber: number, episodeNumber: number) =>
      episode({ seasonNumber, episodeNumber })
    const missing = episode({ episodeNumber: 3, episodeFile: undefined })
    const seasons = showSources([at(0, 1), at(2, 1), at(1, 2), at(1, 1), missing], [])
    expect(seasons.map((s) => [s.season, s.episodes.map((e) => e.episode.episodeNumber)])).toEqual([
      [1, [1, 2]],
      [2, [1]],
      [0, [1]],
    ])
  })
})

describe('movieSource', () => {
  const movie = {
    id: 1,
    tmdbId: 1,
    title: 'Film',
    monitored: true,
    hasFile: true,
    isAvailable: true,
  }

  it('falls back to the file name from before the rename', () => {
    const movieFile = { ...file(), originalFilePath: 'Film 1995 BD/Film.1995.x264-GRP.mkv' }
    expect(movieSource({ ...movie, movieFile })?.name).toBe('Film.1995.x264-GRP')
    const windows = { ...movieFile, originalFilePath: 'Film 1995 BD\\Film.1995.x264-GRP.mkv' }
    expect(movieSource({ ...movie, movieFile: windows })?.name).toBe('Film.1995.x264-GRP')
    expect(movieSource(movie)).toBeUndefined()
  })
})
