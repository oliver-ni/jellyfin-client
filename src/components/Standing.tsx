import * as stylex from '@stylexjs/stylex'
import { useRef, type ReactNode, type Ref } from 'react'
import type { QueueItem } from '@/arr/api'
import { downloaded, leading, type Standing as StandingValue } from '@/arr/state'
import { episodes, formatDate, timeAgo, timeLeft } from '@/lib/format'
import { markDownloading, outcome } from '@/lib/request-reasons'
import { colors, motion, radii, space } from '@/theme/tokens.stylex'
import { Reason } from './Reason'

const downloadText = (downloads: QueueItem[], n: number) => {
  const any = (states: string[]) =>
    downloads.some((d) => states.includes(d.trackedDownloadState ?? ''))
  if (any(['importBlocked'])) return 'Downloaded, import blocked'
  if (any(['downloading'])) return n > 1 ? `Downloading ${episodes(n)}` : 'Downloading'
  if (any(['importPending', 'importing'])) return 'Importing'
  if (any(['failedPending', 'failed'])) return 'Download failed'
  return 'Queued'
}

/** What is happening to whatever isn't here, in a line; `null` when all of it is. */
function text(s: StandingValue): string | null {
  switch (leading(s.counts)) {
    case 'downloading':
      return downloadText(s.downloads, s.counts.downloading)
    case 'missing':
      if (s.searches.length > 0) return outcome(s.searches)
      return s.lastSearch ? `Last searched ${timeAgo(s.lastSearch)}` : 'Not searched yet'
    case 'unaired':
      return s.nextAir ? `Next episode ${formatDate(s.nextAir)}` : 'Not out yet'
    case 'unmonitored':
      return s.counts.here ? `${s.counts.unmonitored} not monitored` : 'Not monitored'
    case 'requested':
      return 'Requested'
    case 'declined':
      return 'Declined'
    default:
      return null
  }
}

/**
 * Where something stands, drawn the same wherever it shows: a line, under how much is here when
 * part of it is, over a bar while there is a part or a download to measure. The bar is solid while
 * something is downloading and faint when nothing is.
 */
export function Standing({
  standing: s,
  size,
  style,
}: {
  standing: StandingValue
  size?: 'lg'
  style?: stylex.StyleXStyles
}) {
  const root = useRef<HTMLSpanElement>(null)
  const line = text(s)
  if (!line) return null
  const searches = s.searches.length ? markDownloading(s.searches, s.downloads) : undefined
  const { here } = s.counts
  const moving = s.downloads.length > 0
  const status = <Reason text={line} searches={searches} anchor={root} />
  if (!here && !moving) return <Reason text={line} searches={searches} />
  const arrived = downloaded(s.downloads)
  const progress = moving
    ? [`${Math.round(arrived * 100)}%`, timeLeft(s.downloads.map((d) => d.timeleft))]
        .filter(Boolean)
        .join(' · ')
    : null
  return (
    <ProgressLine
      ref={root}
      label={here ? `${here} of ${episodes(s.tracked)}` : status}
      detail={
        <>
          {here > 0 && status}
          {here > 0 && progress && ' · '}
          {progress}
        </>
      }
      fraction={here ? here / s.tracked : arrived}
      secondaryFraction={
        here > 0 && s.counts.downloading > 0 ? s.counts.downloading / s.tracked : undefined
      }
      faint={!moving}
      size={size}
      style={style}
    />
  )
}

/** The shared progress presentation; each service supplies its own counts and status words. */
export function ProgressLine({
  label,
  detail,
  fraction,
  secondaryFraction,
  faint,
  size,
  style,
  ref,
}: {
  label: ReactNode
  detail?: ReactNode
  fraction: number
  secondaryFraction?: number
  faint?: boolean
  size?: 'lg'
  style?: stylex.StyleXStyles
  ref?: Ref<HTMLSpanElement>
}) {
  const width = (value: number) => ({ width: `${value * 100}%` })
  return (
    <span ref={ref} {...stylex.props(styles.root, size === 'lg' && styles.lg, style)}>
      <span>{label}</span>
      <span {...stylex.props(styles.detail)}>{detail}</span>
      <span {...stylex.props(styles.track)}>
        <span {...stylex.props(styles.bar, faint && styles.faint)} style={width(fraction)} />
        {secondaryFraction !== undefined && (
          <span {...stylex.props(styles.bar, styles.faint)} style={width(secondaryFraction)} />
        )}
      </span>
    </span>
  )
}

/** How much of something downloading is here, opening what its searches found. */
export function HereCount({ standing: s, film }: { standing: StandingValue; film?: boolean }) {
  const { here } = s.counts
  const searches = s.searches.length ? markDownloading(s.searches, s.downloads) : undefined
  if (film && !searches) return null
  const count = here ? `${here} of ${episodes(s.tracked)}` : episodes(s.tracked)
  return <Reason text={film ? 'Downloading' : count} searches={searches} />
}

const styles = stylex.create({
  root: {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: space.xxs,
    minWidth: 220,
    fontSize: 13,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    color: colors.textMuted,
  },
  lg: {
    minWidth: 320,
    fontSize: 15,
  },
  detail: {
    marginBottom: space.xs,
  },
  track: {
    display: 'flex',
    width: '100%',
    height: 3,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceHover,
    overflow: 'hidden',
  },
  bar: {
    display: 'block',
    height: '100%',
    flexShrink: 0,
    backgroundColor: colors.progress,
    transitionProperty: 'width',
    transitionDuration: motion.slow,
    transitionTimingFunction: motion.ease,
  },
  faint: {
    opacity: 0.35,
  },
})
