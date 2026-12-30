import * as stylex from '@stylexjs/stylex'
import { ArrowDown } from '@phosphor-icons/react'
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import type { QueueItem } from '@/arr/api'
import { useDownloads } from '@/arr/queries'
import { downloaded, stuck, type Download } from '@/arr/state'
import { timeLeft } from '@/lib/format'
import { focus } from '@/theme/focus'
import { glass, overlay } from '@/theme/glass'
import { busy } from '@/theme/busy'
import { heading } from '@/theme/text'
import { colors, motion, radii, sizes, space } from '@/theme/tokens.stylex'
import { Progress } from './Progress'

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
  const active = !stuck(item)
  const [name, rest] = titled ? [title, part] : [part ?? title, detail]
  return (
    <li title={item.title} {...stylex.props(styles.row)}>
      <span {...stylex.props(styles.line)}>
        <span {...stylex.props(styles.name)}>
          {name}
          {rest && <span {...stylex.props(styles.muted)}> {rest}</span>}
        </span>
        {arrived < 1 && <span>{Math.round(arrived * 100)}%</span>}
      </span>
      <Progress
        value={active && (arrived === 0 || arrived === 1) ? undefined : arrived}
        active={active}
        tone={active ? undefined : 'danger'}
      />
      <span {...stylex.props(styles.line, styles.small)}>
        <span {...stylex.props(stuck(item) && styles.stuck)}>{status(item)}</span>
        <span>
          {gigabytes(item.size - item.sizeleft)} of {gigabytes(item.size)} GB
        </span>
      </span>
    </li>
  )
}

function DownloadList({ downloads, titled }: { downloads: Download[]; titled: boolean }) {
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

const RADIUS = 18.75
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * Opens what is downloading, ringed by how much of it has arrived: everything from the nav, or
 * one show's from its hero. Nothing when nothing is.
 */
export function DownloadsButton({ show }: { show?: { tvdbId?: number; tmdbId: number } }) {
  const downloads = useDownloads(show)
  if (downloads.length === 0) return null
  const arrived = downloaded(downloads.map((d) => d.item))
  const active = downloads.some((d) => !stuck(d.item))
  const unmeasured = active && (arrived === 0 || arrived === 1)
  return (
    <DialogTrigger>
      <Button
        aria-label={show ? 'Downloads' : 'All downloads'}
        {...stylex.props(focus.ring, styles.button, show ? styles.onHero : glass.surface)}
      >
        <svg
          viewBox="0 0 40 40"
          aria-hidden
          {...stylex.props(styles.ring, unmeasured && busy.spin)}
        >
          <circle
            cx={20}
            cy={20}
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            {...stylex.props(!unmeasured && busy.glide)}
            strokeDasharray={`${(unmeasured ? 0.25 : arrived) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          />
        </svg>
        <ArrowDown size={show ? 18 : 16} weight="bold" {...stylex.props(active && busy.pulse)} />
      </Button>
      <Popover
        placement={show ? 'bottom start' : 'bottom end'}
        offset={8}
        maxHeight={520}
        {...stylex.props(glass.panel, overlay.popover, styles.popover)}
      >
        <Dialog aria-label="Downloads" {...stylex.props(styles.dialog)}>
          <DownloadList downloads={downloads} titled={!show} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

const styles = stylex.create({
  list: {
    margin: 0,
    padding: 0,
    listStyle: 'none',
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
  button: {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    width: sizes.navControl,
    height: sizes.navControl,
    borderRadius: radii.full,
    color: colors.text,
    cursor: 'pointer',
  },
  onHero: {
    width: 46,
    height: 46,
    color: colors.heroText,
    backgroundColor: { default: colors.heroSurface, '[data-hovered]': colors.heroSurfaceHover },
    boxShadow: {
      default: `inset 0 0 0 1px ${colors.heroBorder}`,
      '[data-hovered]': `inset 0 0 0 1px ${colors.heroBorderHover}`,
    },
    backdropFilter: 'blur(12px)',
    transitionProperty: 'background-color, box-shadow',
    transitionDuration: motion.fast,
    transitionTimingFunction: motion.ease,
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
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
    padding: space.lg,
    outline: 'none',
  },
})
