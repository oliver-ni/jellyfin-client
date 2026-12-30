import * as stylex from '@stylexjs/stylex'
import { useRef, type ReactNode, type Ref } from 'react'
import type { QueueItem } from '@/arr/api'
import { downloaded, leading, stuck, type Standing as StandingValue } from '@/arr/state'
import { episodes, formatDate, timeAgo, timeLeft } from '@/lib/format'
import { markDownloading, outcome } from '@/lib/request-reasons'
import { colors, space } from '@/theme/tokens.stylex'
import { Progress } from './Progress'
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
  if (s.working) return s.working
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
 * part of it is, over a bar while there is a part or a download to measure. The bar is how much of
 * the downloads has arrived while there are any, and otherwise, faint, how much is here. Work with
 * nothing to measure it by slides along it.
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
  // With all of it here, what's left is the library noticing.
  const here = s.working === 'Adding to library' ? 0 : s.counts.here
  const moving = s.downloads.length > 0
  const status = <Reason text={line} searches={searches} anchor={root} />
  if (!here && !moving && !s.working) return <Reason text={line} searches={searches} />
  const arrived = downloaded(s.downloads)
  const active = s.downloads.some((d) => !stuck(d))
  const unmeasured = s.working ?? (active && (arrived === 0 || arrived === 1))
  const progress =
    moving && !unmeasured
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
      fraction={unmeasured ? undefined : moving ? arrived : here / s.tracked}
      active={active}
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
  active,
  faint,
  size,
  style,
  ref,
}: {
  label: ReactNode
  detail?: ReactNode
  fraction?: number
  active?: boolean
  faint?: boolean
  size?: 'lg'
  style?: stylex.StyleXStyles
  ref?: Ref<HTMLSpanElement>
}) {
  return (
    <span ref={ref} {...stylex.props(styles.root, size === 'lg' && styles.lg, style)}>
      <span>{label}</span>
      <span {...stylex.props(styles.detail)}>{detail}</span>
      <Progress value={fraction} active={active} tone={faint ? 'faint' : undefined} />
    </span>
  )
}

/** How much of something downloading is here, opening what its searches found. */
export function HereCount({ standing: s }: { standing: StandingValue }) {
  const { here } = s.counts
  const searches = s.searches.length ? markDownloading(s.searches, s.downloads) : undefined
  const count = here ? `${here} of ${episodes(s.tracked)}` : episodes(s.tracked)
  return <Reason text={count} searches={searches} />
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
})
