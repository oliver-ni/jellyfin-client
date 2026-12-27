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

/** The other people whose latest episode of the show is this one. */
export function EpisodeWatchers({ episode }: { episode?: number | null }) {
  const people = import.meta.env.DEV ? MOCK_WATCHERS.filter((w) => w.episode === episode) : []
  if (people.length === 0) return null
  return (
    <ul aria-label="Watching" {...stylex.props(styles.list)}>
      {people.map(({ name, percent }) => (
        <li key={name} {...stylex.props(styles.person)}>
          <span aria-hidden {...stylex.props(styles.avatar)}>
            {name.slice(0, 1).toUpperCase()}
          </span>
          <span {...stylex.props(text.ellipsis)}>{name}</span>
          <span {...stylex.props(styles.at)}>
            {percent === 100 ? (
              <Check size={12} weight="bold" aria-label="Watched" />
            ) : (
              `${percent}%`
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

const styles = stylex.create({
  list: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.sm,
    margin: 0,
    marginTop: space.sm,
    padding: 0,
    listStyle: 'none',
  },
  person: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    minWidth: 0,
    height: 28,
    paddingInlineStart: space.xs,
    paddingInlineEnd: space.md,
    borderRadius: radii.full,
    fontSize: 13,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  avatar: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    width: 20,
    height: 20,
    borderRadius: radii.full,
    fontSize: 11,
    fontWeight: 600,
    backgroundColor: colors.surfaceHover,
  },
  at: {
    display: 'flex',
    flexShrink: 0,
    color: colors.textMuted,
    fontVariantNumeric: 'tabular-nums',
  },
})
