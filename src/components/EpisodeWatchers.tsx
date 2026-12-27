import * as stylex from '@stylexjs/stylex'
import { Check } from '@phosphor-icons/react'
import { text } from '@/theme/text'
import { colors, radii, space } from '@/theme/tokens.stylex'

interface Watcher {
  name: string
  episode: number
  /** How far into the episode they are; 100 once they have watched it. */
  percent: number
}

// Mock: Jellyfin only gives a user their own progress, so every season shows the same people.
const MOCK_WATCHERS: readonly Watcher[] = [
  { name: 'theo', episode: 2, percent: 35 },
  { name: 'gojosleftsock69', episode: 3, percent: 80 },
  { name: 'mina', episode: 3, percent: 10 },
  { name: 'juniper', episode: 5, percent: 100 },
]

/** The other people whose latest episode of the show is this one, over the corner of its still. */
export function EpisodeWatchers({
  episode,
  badged,
}: {
  episode?: number | null
  /** The corner already holds the watched badge. */
  badged: boolean
}) {
  const people = import.meta.env.DEV ? MOCK_WATCHERS.filter((w) => w.episode === episode) : []
  if (people.length === 0) return null
  return (
    <ul aria-label="Watching" {...stylex.props(styles.list, badged && styles.besideBadge)}>
      {people.map(({ name, percent }) => (
        <li key={name} {...stylex.props(styles.person)}>
          <span {...stylex.props(text.ellipsis)}>{name}</span>
          <span {...stylex.props(styles.at)}>
            {percent === 100 ? (
              <Check size={12} weight="bold" aria-label="Watched" />
            ) : (
              <Ring percent={percent} />
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Ring({ percent }: { percent: number }) {
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" role="img" aria-label={`${percent}% watched`}>
      <circle cx={6} cy={6} r={5} {...stylex.props(styles.ring, styles.track)} />
      <circle
        cx={6}
        cy={6}
        r={5}
        pathLength={100}
        strokeDasharray={`${percent} 100`}
        transform="rotate(-90 6 6)"
        {...stylex.props(styles.ring, styles.arc)}
      />
    </svg>
  )
}

const styles = stylex.create({
  list: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    right: space.sm,
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  besideBadge: {
    right: 34,
  },
  person: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    height: 22,
    paddingInline: space.sm,
    borderRadius: radii.full,
    fontSize: 11,
    fontWeight: 600,
    color: colors.text,
    backgroundColor: colors.glassStrong,
  },
  at: {
    display: 'flex',
    flexShrink: 0,
  },
  ring: {
    fill: 'none',
    strokeWidth: 2,
  },
  track: {
    stroke: colors.heroBorder,
  },
  arc: {
    stroke: colors.progress,
  },
})
