import * as stylex from '@stylexjs/stylex'
import { Link } from '@tanstack/react-router'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { titleLink } from '@/lib/item-link'
import { focus } from '@/theme/focus'
import { text } from '@/theme/text'
import { colors, motion, radii, space } from '@/theme/tokens.stylex'

export interface UserProgress {
  name: string
  /** The episode they are on; null once they have watched them all. */
  at: { season: number; episode: number } | null
}

// Mock: Jellyfin has no endpoint for this yet, so every series shows the same people.
export const MOCK_PROGRESS: readonly UserProgress[] = [
  { name: 'gojosleftsock69', at: { season: 2, episode: 5 } },
  { name: 'mina', at: { season: 1, episode: 9 } },
  { name: 'theo', at: { season: 1, episode: 2 } },
  { name: 'juniper', at: null },
]

/** Where everyone else is in a series; each person opens the episode they are on. */
export function WatchProgress({
  series,
  people,
}: {
  series: BaseItemDto
  people: readonly UserProgress[]
}) {
  if (people.length === 0) return null
  return (
    <ul aria-label="Watch progress" {...stylex.props(styles.list)}>
      {people.map(({ name, at }) => {
        const content = (
          <>
            <span aria-hidden {...stylex.props(styles.avatar)}>
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span {...stylex.props(text.ellipsis, styles.name)}>{name}</span>
            <span {...stylex.props(styles.at)}>
              {at ? `S${at.season} E${at.episode}` : 'Finished'}
            </span>
          </>
        )
        return (
          <li key={name} {...stylex.props(styles.item)}>
            {at ? (
              <Link
                {...titleLink(series.Id ?? '', series.Name, at)}
                replace
                resetScroll={false}
                {...stylex.props(focus.ring, styles.person, styles.link)}
              >
                {content}
              </Link>
            ) : (
              <span {...stylex.props(styles.person)}>{content}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const styles = stylex.create({
  list: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.sm,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  item: {
    minWidth: 0,
  },
  person: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    height: 36,
    paddingInlineStart: space.xs,
    paddingInlineEnd: space.md,
    borderRadius: radii.full,
    fontSize: 13,
    backgroundColor: colors.surface,
  },
  link: {
    backgroundColor: {
      default: colors.surface,
      ':hover': colors.surfaceHover,
    },
    transitionProperty: 'background-color',
    transitionDuration: motion.fast,
  },
  avatar: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    width: 28,
    height: 28,
    borderRadius: radii.full,
    fontSize: 12,
    fontWeight: 600,
    color: colors.text,
    backgroundColor: colors.surfaceHover,
  },
  name: {
    fontWeight: 600,
    color: colors.text,
  },
  at: {
    flexShrink: 0,
    color: colors.textMuted,
    fontVariantNumeric: 'tabular-nums',
  },
})
