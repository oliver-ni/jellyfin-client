import * as stylex from '@stylexjs/stylex'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { colors, space } from '@/theme/tokens.stylex'

interface Watcher {
  name: string
  color: string
  season: number
  episode: number
  /** How far into the episode they are; 100 once they have watched it. */
  percent: number
}

// Mock: Jellyfin only gives a user their own progress, so every show has the same people.
const MOCK_WATCHERS: readonly Watcher[] = [
  { name: 'theo', color: '#3b6fb5', season: 1, episode: 9, percent: 35 },
  { name: 'gojosleftsock69', color: '#8a4fb8', season: 2, episode: 3, percent: 80 },
  { name: 'mina', color: '#b8505f', season: 2, episode: 3, percent: 10 },
  { name: 'juniper', color: '#3d8a5f', season: 2, episode: 7, percent: 100 },
  { name: 'kai', color: '#a8732e', season: 2, episode: 7, percent: 60 },
  { name: 'rosa', color: '#b04a8a', season: 2, episode: 7, percent: 25 },
  { name: 'sam', color: '#4a7f8c', season: 14, episode: 6, percent: 45 },
  { name: 'noor', color: '#7a6bc4', season: 14, episode: 19, percent: 70 },
]

const watchersOf = (episode: BaseItemDto) =>
  import.meta.env.DEV
    ? MOCK_WATCHERS.filter(
        (w) => w.season === episode.ParentIndexNumber && w.episode === episode.IndexNumber,
      )
    : []

/** The other people whose latest episode of the show is this one. */
export function EpisodeWatchers({
  episode,
  style,
}: {
  episode: BaseItemDto
  style?: stylex.StyleXStyles
}) {
  const people = watchersOf(episode)
  if (people.length === 0) return null
  return (
    <ul aria-label="Watching" {...stylex.props(styles.list, style)}>
      {people.map((person) => (
        <li key={person.name} {...stylex.props(styles.person)}>
          <Avatar {...person} size={24} />
          {person.name}
        </li>
      ))}
    </ul>
  )
}

/** The same people without their names; past `max`, the last place counts the rest. */
export function EpisodeWatcherAvatars({
  episode,
  size,
  max = Infinity,
  style,
}: {
  episode: BaseItemDto
  size: number
  max?: number
  style?: stylex.StyleXStyles
}) {
  const people = watchersOf(episode)
  if (people.length === 0) return null
  const shown = people.length > max ? people.slice(0, max - 1) : people
  const rest = people.length - shown.length
  return (
    <span {...stylex.props(styles.avatars, style)}>
      {shown.map((person) => (
        <Avatar key={person.name} {...person} size={size} />
      ))}
      {rest > 0 && <span {...stylex.props(styles.rest)}>+{rest}</span>}
    </span>
  )
}

/** A person's first letter, ringed by how far into the episode they are. */
function Avatar({
  name,
  color,
  percent,
  size,
}: Omit<Watcher, 'season' | 'episode'> & { size: number }) {
  const center = size / 2
  const circle = { cx: center, cy: center, r: center - 1 }
  return (
    <svg
      width={size}
      height={size}
      role="img"
      aria-label={`${name}, ${percent}% watched`}
      {...stylex.props(styles.avatar)}
    >
      <circle cx={center} cy={center} r={center - 3} fill={color} />
      <circle {...circle} {...stylex.props(styles.ring, styles.track)} />
      <circle
        {...circle}
        pathLength={100}
        strokeDasharray={`${percent} 100`}
        transform={`rotate(-90 ${center} ${center})`}
        {...stylex.props(styles.ring, styles.arc)}
      />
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
  avatar: { flexShrink: 0 },
  ring: { fill: 'none', strokeWidth: 2 },
  track: { stroke: colors.borderStrong },
  arc: { stroke: colors.progress },
  letter: { fill: colors.text, fontWeight: 700 },
  rest: { paddingInline: space.xxs, fontSize: 11, fontWeight: 600, color: colors.textMuted },
})
