import * as stylex from '@stylexjs/stylex'
import type { Watcher } from '@/lib/watch-progress'
import { colors, space } from '@/theme/tokens.stylex'

/** People and how far into an episode they are; past `max`, the last place counts the rest. */
export function EpisodeWatchers({
  people = [],
  max = Infinity,
  style,
}: {
  people?: readonly Watcher[]
  max?: number
  style?: stylex.StyleXStyles
}) {
  if (people.length === 0) return null
  const { shown, rest } = fit(people, max)
  return (
    <ul aria-label="Watching" {...stylex.props(styles.list, style)}>
      {shown.map((person) => (
        <li key={person.userId} {...stylex.props(styles.person)}>
          <Avatar {...person} size={24} />
          {person.name}
        </li>
      ))}
      {rest > 0 && <li {...stylex.props(styles.person)}>+{rest}</li>}
    </ul>
  )
}

function fit(people: readonly Watcher[], max: number) {
  const shown = people.length > max ? people.slice(0, max - 1) : people
  return { shown, rest: people.length - shown.length }
}

/** The same without their names. */
export function EpisodeWatcherAvatars({
  people = [],
  size,
  max = Infinity,
  style,
}: {
  people?: readonly Watcher[]
  size: number
  max?: number
  style?: stylex.StyleXStyles
}) {
  if (people.length === 0) return null
  const { shown, rest } = fit(people, max)
  return (
    <span {...stylex.props(styles.avatars, style)}>
      {shown.map((person) => (
        <Avatar key={person.userId} {...person} size={size} />
      ))}
      {rest > 0 && <span {...stylex.props(styles.rest)}>+{rest}</span>}
    </span>
  )
}

/** A person's first letter, ringed by how far into the episode they are; a check replaces the ring once they finish. */
function Avatar({ name, color, percent, size }: Watcher & { size: number }) {
  const center = size / 2
  const finished = percent === 100
  const circle = { cx: center, cy: center, r: center - 1 }
  return (
    <svg
      width={size}
      height={size}
      role="img"
      aria-label={`${name}, ${percent}% watched`}
      {...stylex.props(styles.avatar)}
    >
      <circle cx={center} cy={center} r={center} {...stylex.props(styles.back)} />
      <circle cx={center} cy={center} r={center - 3} fill={color} />
      {!finished && (
        <>
          <circle {...circle} {...stylex.props(styles.ring, styles.track)} />
          <circle
            {...circle}
            pathLength={100}
            strokeDasharray={`${percent} 100`}
            transform={`rotate(-90 ${center} ${center})`}
            {...stylex.props(styles.ring, styles.arc)}
          />
        </>
      )}
      <text
        x={center}
        y={center}
        dy="0.36em"
        textAnchor="middle"
        fontSize={Math.round(size * 0.46)}
        {...stylex.props(styles.letter)}
      >
        {name.slice(0, 1).toUpperCase()}
      </text>
      {finished && (
        <g transform={`translate(${size - 4.5} ${size - 4.5})`}>
          <circle r={5} {...stylex.props(styles.badge)} />
          <path d="M-2.1 0.1 L-0.6 1.6 L2.2 -1.4" {...stylex.props(styles.check)} />
        </g>
      )}
    </svg>
  )
}

const styles = stylex.create({
  list: {
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: space.md,
    rowGap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  person: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    fontWeight: 500,
    color: colors.textMuted,
  },
  avatars: { display: 'flex', alignItems: 'center', gap: space.xs },
  avatar: { flexShrink: 0, overflow: 'visible' },
  back: { fill: colors.bg },
  badge: { fill: colors.progress, stroke: colors.bg, strokeWidth: 1.5 },
  check: {
    fill: 'none',
    stroke: colors.accentText,
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  ring: { fill: 'none', strokeWidth: 2 },
  track: { stroke: colors.borderStrong },
  arc: { stroke: colors.progress },
  letter: { fill: colors.text, fontWeight: 700 },
  rest: { paddingInline: space.xxs, fontSize: 11, fontWeight: 600, color: colors.textMuted },
})
