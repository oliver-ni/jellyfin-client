import * as stylex from '@stylexjs/stylex'
import type { NamedSearch } from '@/lib/request-reasons'
import { colors, motion, radii, space } from '@/theme/tokens.stylex'
import { Reason } from './Reason'

export interface ProgressValue {
  /** What is moving, or `null` when nothing is. */
  state: string | null
  fraction: number
  /** Share of the bar drawn fainter after `fraction`, for what is on its way but not here. */
  coming?: number
  /** What's happening to what: `Downloading episodes 3–5`. */
  label: string
  /** How far along: `42% · 12m left`. */
  detail: string
  /** What was found for the rest, shown from `detail`. */
  searches?: NamedSearch[]
}

/**
 * A state over a thin bar: `Downloading episodes 3–5` over `42% · 12m left`, or `16 of 24
 * episodes` over what's coming for the rest. The bar is solid while something is moving and
 * faint when nothing is. `title` is the tooltip, for release names.
 */
export function Progress({
  value,
  title,
  size,
}: {
  value: ProgressValue
  title?: string
  size?: 'lg'
}) {
  return (
    <span title={title} {...stylex.props(styles.root, size === 'lg' && styles.lg)}>
      {value.label}
      {/* An empty title keeps the tooltip from covering the searches. */}
      <span title={value.searches && ''} {...stylex.props(styles.detail)}>
        <Reason text={value.detail} searches={value.searches} />
      </span>
      <span {...stylex.props(styles.track)}>
        <span
          {...stylex.props(styles.bar, !value.state && styles.faint)}
          style={{ width: `${value.fraction * 100}%` }}
        />
        {value.coming ? (
          <span
            {...stylex.props(styles.bar, styles.faint)}
            style={{ width: `${value.coming * 100}%` }}
          />
        ) : null}
      </span>
    </span>
  )
}

const styles = stylex.create({
  root: {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: space.xxs,
    minWidth: 220,
    fontSize: 13,
    fontWeight: 500,
    whiteSpace: 'nowrap',
    color: colors.textMuted,
  },
  lg: {
    minWidth: 320,
    fontSize: 15,
  },
  detail: {
    marginBottom: space.xs,
  },
  track: {
    display: 'flex',
    width: '100%',
    height: 3,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceHover,
    overflow: 'hidden',
  },
  bar: {
    display: 'block',
    height: '100%',
    flexShrink: 0,
    backgroundColor: colors.progress,
    transitionProperty: 'width',
    transitionDuration: motion.slow,
    transitionTimingFunction: motion.ease,
  },
  faint: {
    opacity: 0.35,
  },
})
