import type { StyleXStyles } from '@stylexjs/stylex'
import type { QueueItem } from '@/arr/api'
import { leading, tracked, type Standing as StandingValue } from '@/arr/state'
import { episodes, formatDate, timeAgo, timeLeft } from '@/lib/format'
import { markDownloading, outcome } from '@/lib/request-reasons'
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
  switch (leading(s.counts)) {
    case 'downloading':
      return downloadText(s.downloads, s.counts.downloading)
    case 'missing':
      if (s.searches.length > 0) return outcome(s.searches).text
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
 * part of it is, over a bar while there is a part or a download to measure.
 */
export function Standing({
  standing: s,
  size,
  style,
}: {
  standing: StandingValue
  size?: 'lg'
  style?: StyleXStyles
}) {
  const status = text(s)
  if (!status) return null
  const searches = s.searches.length ? markDownloading(s.searches, s.downloads) : undefined
  const [total, here] = [tracked(s), s.counts.here]
  const bytes = s.downloads.reduce((sum, d) => sum + d.size, 0)
  const left = s.downloads.reduce((sum, d) => sum + d.sizeleft, 0)
  const downloaded = bytes ? 1 - left / bytes : 0
  if (!here && s.downloads.length === 0) return <Reason text={status} searches={searches} />
  return (
    <Progress
      size={size}
      style={style}
      value={{
        state: s.downloads.length ? 'downloading' : null,
        fraction: here ? here / total : downloaded,
        coming: here ? s.counts.downloading / total : 0,
        label: here ? `${here} of ${episodes(total)}` : undefined,
        status,
        detail: s.downloads.length
          ? [`${Math.round(downloaded * 100)}%`, timeLeft(s.downloads.map((d) => d.timeleft))]
              .filter(Boolean)
              .join(' · ')
          : undefined,
        searches,
      }}
    />
  )
}
