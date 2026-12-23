import type { BaseItemDto, MediaStream } from '@/api/gen/types.gen'
import { trackLabel } from './format'

/** The audio and subtitle tracks last picked for each series, so the next episode keeps them. */
const KEY = 'jf.trackChoices'

interface Track {
  label: string
  language?: string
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
  const pick = ({ label, language }: Track): Track => ({ label, language })
  const choices = readChoices()
  const choice = { ...choices[seriesId] }
  if (audio) choice.audio = pick(audio)
  if (subtitle !== undefined) choice.subtitle = subtitle && pick(subtitle)
  choices[seriesId] = choice
  localStorage.setItem(KEY, JSON.stringify(choices))
}

/** Stream indexes for the series' remembered tracks; `null` leaves the pick to the server. */
export function rememberedTracks(item: BaseItemDto) {
  const choice = item.SeriesId ? readChoices()[item.SeriesId] : undefined
  const streams = item.MediaSources?.[0]?.MediaStreams ?? []
  const find = (type: MediaStream['Type'], track: Track | null | undefined) => {
    if (!track) return null
    const { label, language } = track
    const candidates = streams.filter((s) => s.Type === type)
    const match =
      candidates.find((s) => trackLabel(s) === label) ??
      candidates.find((s) => language && s.Language === language)
    return match?.Index ?? null
  }
  return {
    audioIndex: find('Audio', choice?.audio),
    subtitleIndex: choice?.subtitle === null ? -1 : find('Subtitle', choice?.subtitle),
  }
}
