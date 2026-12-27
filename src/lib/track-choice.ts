import type { BaseItemDto, MediaStream } from '@/api/gen/types.gen'
import { trackLabel } from './format'

/** The audio and subtitle tracks last picked for each series, so the next episode keeps them. */
const KEY = 'jf.trackChoices'

interface Track {
  label: string
  language?: string
  /** Subtitles only: tells apart full and signs-only tracks that share a label. */
  forced?: boolean
}

interface TrackChoice {
  audio?: Track
  /** `null` when subtitles were turned off. */
  subtitle?: Track | null
}

function readChoices(): Record<string, TrackChoice> {
  return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, TrackChoice>
}

export function rememberTracks(seriesId: string, { audio, subtitle }: TrackChoice) {
  // Only the matching fields: a subtitle track's URL carries the access token.
  const pick = ({ label, language, forced }: Track): Track => ({ label, language, forced })
  const choices = readChoices()
  const choice = { ...choices[seriesId] }
  if (audio) choice.audio = pick(audio)
  if (subtitle !== undefined) choice.subtitle = subtitle && pick(subtitle)
  choices[seriesId] = choice
  localStorage.setItem(KEY, JSON.stringify(choices))
}

/** Stream indexes an item opens with: the series' remembered tracks, else the server's picks. */
export function rememberedTracks(item: BaseItemDto) {
  const choice = item.SeriesId ? readChoices()[item.SeriesId] : undefined
  const source = item.MediaSources?.[0]
  const streams = source?.MediaStreams ?? []
  const find = (type: MediaStream['Type'], track: Track | null | undefined) => {
    if (!track) return null
    const { label, language, forced } = track
    const candidates = streams.filter((s) => s.Type === type)
    const sameLabel = candidates.filter((s) => trackLabel(s) === label)
    const sameRole = (s: MediaStream) => forced === undefined || Boolean(s.IsForced) === forced
    const match =
      sameLabel.find(sameRole) ??
      candidates.find((s) => language && s.Language === language && sameRole(s)) ??
      sameLabel[0]
    return match?.Index ?? null
  }
  return {
    audioIndex: find('Audio', choice?.audio),
    subtitleIndex:
      choice?.subtitle === null
        ? -1
        : (find('Subtitle', choice?.subtitle) ?? source?.DefaultSubtitleStreamIndex ?? -1),
  }
}
