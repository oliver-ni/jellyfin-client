import type { BaseItemDto, MediaStream } from '@/api/gen/types.gen'

const TICKS_PER_MINUTE = 600_000_000

function ticksToMinutes(ticks: number | null | undefined): number {
  return ticks ? Math.round(ticks / TICKS_PER_MINUTE) : 0
}

export function formatRuntime(ticks: number | null | undefined): string | null {
  const total = ticksToMinutes(ticks)
  if (!total) return null
  const h = Math.floor(total / 60)
  const m = total % 60
  return h ? `${h}h ${m}m` : `${m}m`
}

export function remainingMinutes(item: BaseItemDto): number | null {
  const pos = item.UserData?.PlaybackPositionTicks ?? 0
  if (!pos || !item.RunTimeTicks) return null
  return Math.max(1, ticksToMinutes(item.RunTimeTicks - pos))
}

export function episodeCode(item: BaseItemDto): string | null {
  const s = item.ParentIndexNumber
  const e = item.IndexNumber
  return s != null && e != null ? `S${s} E${e}` : null
}

export function itemKindLabel(item: BaseItemDto): string | null {
  switch (item.Type) {
    case 'Movie':
      return 'Film'
    case 'Series':
    case 'Season':
    case 'Episode':
      return 'Series'
    default:
      return null
  }
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return dateFormat.format(d)
}

const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

/** `3 hours ago`, `yesterday`, `12 days ago`; the date itself past a month. */
export function timeAgo(iso: string, now = new Date()): string {
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 60) return relativeFormat.format(-minutes, 'minute')
  if (minutes < 24 * 60) return relativeFormat.format(-Math.round(minutes / 60), 'hour')
  if (minutes < 30 * 24 * 60) return relativeFormat.format(-Math.round(minutes / 1440), 'day')
  return formatDate(iso) ?? ''
}

export const episodes = (n: number) => `${n} ${n === 1 ? 'episode' : 'episodes'}`

/** Sonarr's and Radarr's `D.HH:MM:SS` estimate, in minutes. */
function minutesLeft(estimate: string): number {
  const [s = 0, min = 0, h = 0, d = 0] = estimate.split(/[.:]/).map(Number).reverse()
  return d * 1440 + h * 60 + min + (s >= 30 ? 1 : 0)
}

/** The longest of some downloads' estimates as `1h 12m left`, or `null` when none has one. */
export function timeLeft(estimates: (string | null | undefined)[]): string | null {
  const known = estimates.flatMap((e) => (e ? [minutesLeft(e)] : []))
  if (known.length === 0) return null
  const minutes = Math.max(...known)
  if (minutes < 1) return 'under a minute left'
  const [d, h, min] = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60]
  const parts = d ? [`${d}d`, `${h}h`] : h ? [`${h}h`, `${min}m`] : [`${min}m`]
  return `${parts.join(' ')} left`
}

const languageNames = new Intl.DisplayNames(undefined, { type: 'language', fallback: 'none' })

export function languageName(code: string | null | undefined): string | null {
  if (!code || code === 'und') return null
  try {
    return languageNames.of(code) ?? code
  } catch {
    return code
  }
}

const CODEC_LABELS: Record<string, string> = {
  h264: 'H.264',
  hevc: 'HEVC',
  h265: 'HEVC',
  av1: 'AV1',
  vp9: 'VP9',
  mpeg4: 'MPEG-4',
  aac: 'AAC',
  ac3: 'Dolby Digital',
  eac3: 'Dolby Digital+',
  truehd: 'TrueHD',
  dts: 'DTS',
  flac: 'FLAC',
  opus: 'Opus',
  mp3: 'MP3',
  vorbis: 'Vorbis',
  pcm_s16le: 'PCM',
  subrip: 'SRT',
  srt: 'SRT',
  ass: 'ASS',
  ssa: 'SSA',
  pgssub: 'PGS',
  dvdsub: 'VobSub',
  webvtt: 'WebVTT',
}

export function codecLabel(codec: string | null | undefined): string | null {
  if (!codec) return null
  const key = codec.toLowerCase()
  return CODEC_LABELS[key] ?? codec.toUpperCase()
}

export function resolutionLabel(
  width: number | null | undefined,
  height: number | null | undefined,
): string | null {
  if (!width && !height) return null
  const w = width ?? 0
  const h = height ?? 0
  if (w >= 3800 || h >= 2100) return '4K'
  if (w >= 1900 || h >= 1060) return '1080p'
  if (w >= 1260 || h >= 700) return '720p'
  if (h) return `${h}p`
  return null
}

function channelLabel(
  channels: number | null | undefined,
  layout: string | null | undefined,
): string | null {
  if (layout) return layout.replace('(side)', '').replace('stereo', '2.0').replace('mono', '1.0')
  if (!channels) return null
  if (channels === 1) return '1.0'
  if (channels === 2) return '2.0'
  if (channels === 6) return '5.1'
  if (channels === 8) return '7.1'
  return `${channels}ch`
}

/** Every Dolby Vision profile reads as "Dolby Vision", whatever fallback layer it carries. */
function rangeLabel(range: MediaStream['VideoRangeType']): string | null {
  if (!range || range === 'SDR' || range === 'Unknown' || range === 'DOVIInvalid') return null
  if (range.startsWith('DOVI')) return 'Dolby Vision'
  if (range === 'HDR10Plus') return 'HDR10+'
  return range
}

export function videoStreamLabel(s: MediaStream): string {
  const parts = [resolutionLabel(s.Width, s.Height), codecLabel(s.Codec)]
  parts.push(rangeLabel(s.VideoRangeType))
  return parts.filter(Boolean).join(' · ')
}

export function audioStreamLabel(s: MediaStream): string {
  return [languageName(s.Language), codecLabel(s.Codec), channelLabel(s.Channels, s.ChannelLayout)]
    .filter(Boolean)
    .join(' · ')
}

export function unique<T>(xs: readonly (T | null | undefined)[]): T[] {
  return [...new Set(xs.filter((x): x is T => x != null))]
}

/** Overviews from some metadata providers contain HTML; flatten to plain text with newlines. */
export function plainText(html: string | null | undefined): string | null {
  if (!html) return null
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  for (const br of body.querySelectorAll('br')) br.replaceWith('\n')
  for (const p of body.querySelectorAll('p + p')) p.prepend('\n\n')
  const text = body.textContent.replace(/\n\s*\n/g, '\n\n').trim()
  return text || null
}

/** "Language · codec · channels", led by the stream title only when it says something more. */
export function trackLabel(s: MediaStream): string {
  const tech =
    s.Type === 'Audio'
      ? audioStreamLabel(s)
      : [languageName(s.Language), codecLabel(s.Codec)].filter(Boolean).join(' · ')
  const title = s.Title?.trim()
  if (!title) return tech || 'Unknown'
  const known = tech.toLowerCase()
  const novel = title
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .some((w) => w && !known.includes(w))
  return novel && tech ? `${title} · ${tech}` : novel ? title : tech
}

/** An item's video, audio and subtitle streams as shown in its facts. */
export function streamLabels(item: BaseItemDto) {
  const of = (type: string) => (item.MediaStreams ?? []).filter((s) => s.Type === type)
  return {
    video: of('Video').map(videoStreamLabel)[0],
    audio: unique(of('Audio').map(audioStreamLabel)),
    subtitles: unique(of('Subtitle').map((s) => languageName(s.Language) ?? s.Title)),
  }
}
