import type { Episode, EpisodeImport, MediaFile, Movie } from './api'

/** Where a file came from. */
export interface Source {
  /** The release's name, else the file's from before it was renamed, else its name now. */
  name: string
  quality: string
  group?: string
}

export interface EpisodeSource extends Source {
  episode: Episode
}

export interface SeasonSources {
  season: number
  episodes: EpisodeSource[]
}

const baseName = (path: string) =>
  path
    .split(/[\\/]/)
    .at(-1)!
    .replace(/\.[^.]+$/, '')

const source = (file: MediaFile, name: string | undefined): Source => ({
  name: name || baseName(file.relativePath),
  quality: file.quality.quality.name,
  group: file.releaseGroup,
})

export const movieSource = ({ movieFile: file }: Movie): Source | undefined =>
  file && source(file, file.sceneName || (file.originalFilePath && baseName(file.originalFilePath)))

/** A show's files by season, specials last. */
export function showSources(episodes: Episode[], imports: EpisodeImport[]): SeasonSources[] {
  const titles = new Map(imports.map((i) => [i.data.fileId, i.sourceTitle]))
  const seasons = new Map<number, EpisodeSource[]>()
  for (const episode of episodes.toSorted((a, b) => a.episodeNumber - b.episodeNumber)) {
    const file = episode.episodeFile
    if (!file) continue
    const row = { episode, ...source(file, file.sceneName || titles.get(String(file.id))) }
    const rows = seasons.get(episode.seasonNumber)
    if (rows) rows.push(row)
    else seasons.set(episode.seasonNumber, [row])
  }
  return [...seasons]
    .map(([season, rows]) => ({ season, episodes: rows }))
    .sort((a, b) => (a.season || Infinity) - (b.season || Infinity))
}
