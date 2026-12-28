import * as stylex from '@stylexjs/stylex'
import { ArrowDown } from '@phosphor-icons/react'
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import type { QueueItem } from '@/arr/api'
import { useDownloads } from '@/arr/queries'
import { downloaded, stuck, type Download } from '@/arr/state'
import { timeLeft } from '@/lib/format'
import { focus } from '@/theme/focus'
import { glass, overlay } from '@/theme/glass'
import { heading } from '@/theme/text'
import { colors, motion, radii, sizes, space } from '@/theme/tokens.stylex'

const STATUS: Record<string, string> = {
  importPending: 'Importing',
  importing: 'Importing',
  importBlocked: 'Import blocked',
  failedPending: 'Download failed',
  failed: 'Download failed',
}

const status = (q: QueueItem) =>
  STATUS[q.trackedDownloadState ?? ''] ??
  (q.sizeleft === q.size ? 'Queued' : (timeLeft([q.timeleft]) ?? 'Downloading'))

const gigabytes = (bytes: number) => (bytes / 1e9).toFixed(1)

function Row({ download, titled }: { download: Download; titled: boolean }) {
  const { item, title, part, detail } = download
  const arrived = downloaded([item])
  const [name, rest] = titled ? [title, part] : [part ?? title, detail]
  return (
    <li title={item.title} {...stylex.props(styles.row)}>
      <span {...stylex.props(styles.line)}>
        <span {...stylex.props(styles.name)}>
          {name}
          {rest && <span {...stylex.props(styles.muted)}> {rest}</span>}
        </span>
        <span>{Math.round(arrived * 100)}%</span>
      </span>
      <span {...stylex.props(styles.track)}>
        <span
          {...stylex.props(styles.bar, stuck(item) && styles.stuckBar)}
          style={{ width: `${arrived * 100}%` }}
        />
      </span>
      <span {...stylex.props(styles.line, styles.small)}>
        <span {...stylex.props(stuck(item) && styles.stuck)}>{status(item)}</span>
        <span>
          {gigabytes(item.size - item.sizeleft)} of {gigabytes(item.size)} GB
        </span>
      </span>
    </li>
  )
}

function DownloadList({ downloads, titled = false }: { downloads: Download[]; titled?: boolean }) {
  return (
    <>
      <h2 {...stylex.props(heading.section)}>
        Downloads <span {...stylex.props(styles.muted)}>{downloads.length}</span>
      </h2>
      <ul {...stylex.props(styles.list)}>
        {downloads.map((d) => (
          <Row key={`${d.title}/${d.item.id}`} download={d} titled={titled} />
        ))}
      </ul>
    </>
  )
}

/** What is downloading of one show; nothing when nothing is. */
export function ShowDownloads({
  show,
  style,
}: {
  show: { tvdbId?: number; tmdbId: number }
  style?: stylex.StyleXStyles
}) {
  const downloads = useDownloads(show)
  if (downloads.length === 0) return null
  return (
    <section {...stylex.props(styles.section, style)}>
      <DownloadList downloads={downloads} />
    </section>
  )
}

const RADIUS = 18.75
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** The nav's way into every download, ringed by how much of them has arrived. */
export function DownloadsButton() {
  const downloads = useDownloads()
  if (downloads.length === 0) return null
  const arrived = downloaded(downloads.map((d) => d.item))
  return (
    <DialogTrigger>
      <Button aria-label="Downloads" {...stylex.props(focus.ring, glass.surface, styles.button)}>
        <svg viewBox="0 0 40 40" aria-hidden {...stylex.props(styles.ring)}>
          <circle
            cx={20}
            cy={20}
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeDasharray={`${arrived * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          />
        </svg>
        <ArrowDown size={16} weight="bold" />
      </Button>
      <Popover
        placement="bottom end"
        offset={8}
        maxHeight={520}
        {...stylex.props(glass.panel, overlay.popover, styles.popover)}
      >
        <Dialog aria-label="Downloads" {...stylex.props(styles.section, styles.dialog)}>
          <DownloadList downloads={downloads} titled />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

const styles = stylex.create({
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
  },
  list: {
    margin: 0,
    padding: 0,
    listStyle: 'none',
    minHeight: 0,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
  },
  row: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    fontSize: 14,
    fontWeight: 500,
    fontVariantNumeric: 'tabular-nums',
  },
  line: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: space.md,
  },
  name: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  muted: {
    fontWeight: 400,
    color: colors.textMuted,
  },
  small: {
    fontSize: 13,
    fontWeight: 400,
    color: colors.textMuted,
  },
  stuck: {
    color: colors.danger,
  },
  track: {
    height: 3,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceHover,
    overflow: 'hidden',
  },
  bar: {
    display: 'block',
    height: '100%',
    backgroundColor: colors.progress,
    transitionProperty: 'width',
    transitionDuration: motion.slow,
    transitionTimingFunction: motion.ease,
  },
  stuckBar: {
    backgroundColor: colors.danger,
  },
  button: {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    width: sizes.navControl,
    height: sizes.navControl,
    borderRadius: radii.full,
    color: colors.text,
  },
  ring: {
    position: 'absolute',
    inset: 0,
    transform: 'rotate(-90deg)',
  },
  popover: {
    width: `min(360px, calc(100vw - 2 * ${sizes.pageGutter}))`,
    overflowY: 'auto',
    borderRadius: radii.xl,
  },
  dialog: {
    padding: space.lg,
    outline: 'none',
  },
})
