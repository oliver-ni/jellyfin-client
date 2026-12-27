import * as stylex from '@stylexjs/stylex'
import { Link, type LinkProps } from '@tanstack/react-router'
import { motion as m } from 'motion/react'
import type { ReactNode } from 'react'
import { fadeUp } from '@/lib/motion'
import { STATES, type State } from '@/arr/state'
import { focus } from '@/theme/focus'
import { list } from '@/theme/list'
import { media } from '@/theme/media'
import { text } from '@/theme/text'
import { colors, motion, radii, space } from '@/theme/tokens.stylex'
import { BlurImage } from './BlurImage'

export interface RequestEntry {
  key: string
  group: State
  /** The entry as a row, in every group but `here`. */
  row: ReactNode
  /** The entry as a poster card, in the `here` grid. */
  card: ReactNode
}

const LABEL: Record<State, string> = {
  downloading: 'Downloading now',
  missing: 'Missing',
  unaired: 'Waiting for next episode',
  unmonitored: 'Not monitored',
  requested: 'Requested',
  here: 'In your library',
  declined: 'Declined',
  absent: 'No longer in the library',
}

/** Requests sorted into the groups that say where each stands, with a count on each group. */
export function RequestGroups({
  entries,
  animateKey,
}: {
  entries: RequestEntry[]
  animateKey?: string
}) {
  return (
    <m.div
      key={animateKey}
      initial="hidden"
      animate="show"
      variants={fadeUp}
      {...stylex.props(styles.groups)}
    >
      {STATES.map((g) => {
        const members = entries.filter((e) => e.group === g)
        if (members.length === 0) return null
        return (
          <section key={g} {...stylex.props(styles.group)}>
            <h2 {...stylex.props(list.faint)}>
              {LABEL[g]}
              <span {...stylex.props(styles.count)}>{members.length}</span>
            </h2>
            <ul {...stylex.props(styles.list, g === 'here' && styles.grid)}>
              {members.map((e) => (
                <li key={e.key}>{g === 'here' ? e.card : e.row}</li>
              ))}
            </ul>
          </section>
        )
      })}
    </m.div>
  )
}

export interface RequestRowProps {
  link: Pick<LinkProps, 'to' | 'params' | 'search'>
  poster: string | null | undefined
  name: string
  meta: string
  /** The link's tooltip, for release names. */
  title?: string
  /** Trailing status: a progress bar, or a word on why there is none. */
  children?: ReactNode
}

export function RequestRow({ link, poster, name, meta, title, children }: RequestRowProps) {
  return (
    <div {...stylex.props(styles.row)}>
      <BlurImage src={poster} alt="" style={styles.poster} />
      <span {...stylex.props(styles.copy)}>
        <span {...stylex.props(text.ellipsis, styles.name)}>{name}</span>
        <span {...stylex.props(text.ellipsis)}>{meta}</span>
      </span>
      {/* Over the row rather than around it, so the status can hold a button of its own. */}
      <Link
        {...link}
        aria-label={name}
        title={title}
        {...stylex.props(focus.ring, media.fill, styles.link)}
      />
      {children}
    </div>
  )
}

const styles = stylex.create({
  groups: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xl,
    marginTop: space.sm,
  },
  group: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
  },
  count: {
    marginLeft: space.sm,
    opacity: 0.6,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    listStyle: 'none',
    padding: 0,
    margin: 0,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
    gap: space.lg,
    paddingTop: space.xs,
  },
  row: {
    position: 'relative',
    display: 'grid',
    // On a phone the status sits under the name, which needs the full width.
    gridTemplateColumns: {
      default: 'auto minmax(0, 1fr) auto',
      '@media (max-width: 720px)': 'auto minmax(0, 1fr)',
    },
    alignItems: 'center',
    columnGap: space.md,
    rowGap: space.xs,
    paddingBlock: space.sm,
    paddingInline: space.md,
    marginInline: `calc(-1 * ${space.md})`,
    borderRadius: radii.md,
    fontSize: 13,
    color: colors.textMuted,
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surface,
    },
    transitionProperty: 'background-color',
    transitionDuration: motion.fast,
  },
  link: {
    borderRadius: 'inherit',
  },
  poster: {
    gridRow: { default: null, '@media (max-width: 720px)': 'span 2' },
    width: 44,
    aspectRatio: '2 / 3',
    borderRadius: radii.xs,
    backgroundColor: colors.skeleton,
    flexShrink: 0,
  },
  copy: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxs,
    minWidth: 0,
  },
  name: {
    fontSize: 15,
    fontWeight: 600,
    color: colors.text,
  },
})
