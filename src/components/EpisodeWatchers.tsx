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
  const v = new URLSearchParams(location.search).get('mock') ?? sessionStorage.getItem('mock')
  const place = sessionStorage.getItem('place')
  const bright = `color-mix(in oklab, ${color}, white 30%)`
  const dim = `color-mix(in oklab, ${color} 38%, ${'#0a0a0c'})`
  const full = v === '2' || v === '3' || v === '4'
  const r = full ? center - 1 : center - (v === '1' ? (finished ? 0 : 3.5) : 3)
  return (
    <svg
      width={size}
      height={size}
      role="img"
      aria-label={`${name}, ${percent}% watched`}
      {...stylex.props(styles.avatar)}
      style={place === 'a' || place === 'b' ? { marginRight: -4 } : undefined}
    >
      <circle cx={center} cy={center} r={r} fill={v === '2' && !finished ? dim : color} />
      {!finished && v === '1' && (
        <circle cx={center} cy={center} r={center - 1} fill="none" stroke={dim} strokeWidth={2} />
      )}
      {!finished && v === '2' && (
        <circle
          cx={center}
          cy={center}
          r={r}
          fill={color}
          style={{ clipPath: `inset(${100 - percent}% 0 0 0)` }}
        />
      )}
      {!finished && v === '3' && (
        <g strokeWidth={2.5} strokeLinecap="round">
          <path d={`M2 ${size + 3.5} H${size - 2}`} stroke={dim} />
          <path d={`M2 ${size + 3.5} H${2 + ((size - 4) * percent) / 100}`} stroke={bright} />
        </g>
      )}
      {!finished && !full && (
        <circle
          cx={center}
          cy={center}
          r={center - 1}
          pathLength={100}
          strokeDasharray={`${percent} 100`}
          transform={`rotate(-90 ${center} ${center})`}
          {...stylex.props(styles.ring)}
          style={v === '1' ? { stroke: bright } : undefined}
        />
      )}
      {place !== 'c' && (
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
      )}
      {finished && place !== 'c' && (
        <g
          transform={
            place
              ? `translate(${size - 2.5} ${size - 2.5}) scale(0.75)`
              : `translate(${size - 4.5} ${size - 4.5})`
          }
        >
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
  badge: { fill: colors.progress },
  check: {
    fill: 'none',
    stroke: colors.accentText,
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  ring: { fill: 'none', stroke: colors.progress, strokeWidth: 2 },
  letter: { fill: colors.text, fontWeight: 700 },
  rest: { paddingInline: space.xxs, fontSize: 11, fontWeight: 600, color: colors.textMuted },
})
