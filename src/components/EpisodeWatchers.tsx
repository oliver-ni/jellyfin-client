import * as stylex from '@stylexjs/stylex'
import { Check } from '@phosphor-icons/react'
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

const watchersOf = (episode?: number | null) =>
  import.meta.env.DEV ? MOCK_WATCHERS.filter((w) => w.episode === episode) : []

/** The other people whose latest episode of the show is this one. */
export function EpisodeWatchers({
  episode,
  style,
}: {
  episode?: number | null
  style?: stylex.StyleXStyles
}) {
  const people = watchersOf(episode)
  if (people.length === 0) return null
  return (
    <ul aria-label="Watching" {...stylex.props(styles.list, style)}>
      {people.map(({ name, percent }) => (
        <li key={name} {...stylex.props(styles.person)}>
          {name}
          {percent === 100 ? (
            <Check size={12} weight="bold" aria-label="Watched" />
          ) : (
            <Ring percent={percent} size={12} label={`${percent}% watched`} />
          )}
        </li>
      ))}
    </ul>
  )
}

/** The same people as first letters inside their rings, for where names don't fit. */
export function EpisodeWatcherRings({
  episode,
  size,
  style,
}: {
  episode?: number | null
  size: number
  style?: stylex.StyleXStyles
}) {
  const people = watchersOf(episode)
  if (people.length === 0) return null
  return (
    <span {...stylex.props(styles.rings, style)}>
      {people.map(({ name, percent }) => (
        <Ring
          key={name}
          percent={percent}
          size={size}
          label={`${name}, ${percent}% watched`}
          letter={name.slice(0, 1).toUpperCase()}
        />
      ))}
    </span>
  )
}

function Ring({
  percent,
  size,
  label,
  letter,
}: {
  percent: number
  size: number
  label: string
  letter?: string
}) {
  const center = size / 2
  const circle = { cx: center, cy: center, r: center - 1 }
  return (
    <svg width={size} height={size} role="img" aria-label={label} {...stylex.props(styles.svg)}>
      <circle {...circle} {...stylex.props(styles.ring, styles.track)} />
      <circle
        {...circle}
        pathLength={100}
        strokeDasharray={`${percent} 100`}
        transform={`rotate(-90 ${center} ${center})`}
        {...stylex.props(styles.ring, styles.arc)}
      />
      {letter && (
        <text
          x={center}
          y={center}
          dy="0.36em"
          textAnchor="middle"
          fontSize={size / 2}
          {...stylex.props(styles.letter)}
        >
          {letter}
        </text>
      )}
    </svg>
  )
}

const styles = stylex.create({
  list: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  person: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    height: 24,
    paddingInline: space.sm,
    borderRadius: radii.full,
    fontSize: 12,
    fontWeight: 600,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  rings: { display: 'flex', gap: space.xs },
  svg: { flexShrink: 0 },
  ring: { fill: 'none', strokeWidth: 2 },
  track: { stroke: colors.heroBorder },
  arc: { stroke: colors.progress },
  letter: { fill: colors.text, fontWeight: 700 },
})
