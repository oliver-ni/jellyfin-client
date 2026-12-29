import * as stylex from '@stylexjs/stylex'
import type { Watcher } from '@/lib/watch-progress'
import { colors, space } from '@/theme/tokens.stylex'

/** People and how far into an episode they are; past `max`, the last place counts the rest. Without `names`, hovering tells who. */
export function EpisodeWatchers({
  people = [],
  max = Infinity,
  names = true,
  style,
}: {
  people?: readonly Watcher[]
  max?: number
  names?: boolean
  style?: stylex.StyleXStyles
}) {
  if (people.length === 0) return null
  const { shown, rest } = fit(people, max)
  const others = people.slice(shown.length).map(describe).join('; ')
  return (
    <ul aria-label="Watching" {...stylex.props(styles.list, style)}>
      {shown.map((person) => (
        <li
          key={person.userId}
          title={names ? undefined : describe(person)}
          {...stylex.props(styles.person)}
        >
          <Avatar {...person} size={24} />
          {names && person.name}
        </li>
      ))}
      {rest > 0 && (
        <li title={names ? undefined : others} {...stylex.props(styles.person)}>
          <span role="img" aria-label={others}>
            +{rest}
          </span>
        </li>
      )}
    </ul>
  )
}

const describe = ({ name, percent }: Pick<Watcher, 'name' | 'percent'>) =>
  `${name}, ${percent}% watched`

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.slice(0, 1).toUpperCase())
    .join('')

function fit(people: readonly Watcher[], max: number) {
  const shown = people.length > max ? people.slice(0, max - 1) : people
  return { shown, rest: people.length - shown.length }
}

/** The same without their names; `overlap` tucks each under the one before. */
export function EpisodeWatcherAvatars({
  people = [],
  size,
  max = Infinity,
  overlap = false,
  style,
}: {
  people?: readonly Watcher[]
  size: number
  max?: number
  overlap?: boolean
  style?: stylex.StyleXStyles
}) {
  if (people.length === 0) return null
  const { shown, rest } = fit(people, max)
  return (
    <span {...stylex.props(styles.avatars, overlap && styles.overlapping, style)}>
      {shown.map((person, i) => (
        <Avatar
          key={person.userId}
          {...person}
          size={size}
          style={overlap && styles.overlapped(shown.length - i)}
        />
      ))}
      {rest > 0 && <span {...stylex.props(styles.rest)}>+{rest}</span>}
    </span>
  )
}

/** A person's initials on a circle that fills with how far into the episode they are, checked once they finish. */
function Avatar({
  name,
  color,
  percent,
  size,
  style,
}: Watcher & { size: number; style?: stylex.StyleXStyles | false }) {
  const center = size / 2
  const finished = percent === 100
  const circle = { cx: center, cy: center, r: center, fill: color }
  const badge = size * 0.19
  return (
    <svg
      width={size}
      height={size}
      role="img"
      aria-label={describe({ name, percent })}
      {...stylex.props(styles.avatar, style)}
    >
      <circle {...circle} {...stylex.props(!finished && styles.unwatched)} />
      {!finished && <circle {...circle} style={{ clipPath: `inset(${100 - percent}% 0 0)` }} />}
      <text
        x={center}
        y={center}
        dy="0.36em"
        textAnchor="middle"
        fontSize={Math.round(size * 0.4)}
        {...stylex.props(styles.letter)}
      >
        {initials(name)}
      </text>
      {finished && (
        <g transform={`translate(${size - badge / 2} ${size - badge / 2}) scale(${badge / 5})`}>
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
  overlapping: { gap: 0 },
  overlapped: (layer: number) => ({
    zIndex: layer,
    marginInlineStart: { default: -3, ':first-child': 0 },
  }),
  avatar: { flexShrink: 0, overflow: 'visible' },
  unwatched: { filter: 'brightness(0.4)' },
  badge: { fill: colors.progress },
  check: {
    fill: 'none',
    stroke: colors.accentText,
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  letter: { fill: colors.text, fontWeight: 700 },
  rest: { paddingInline: space.xxs, fontSize: 11, fontWeight: 600, color: colors.text },
})
