import * as stylex from '@stylexjs/stylex'
import { colors, motion, radii } from '@/theme/tokens.stylex'

const slide = stylex.keyframes({
  from: { transform: 'translateX(-100%)' },
  to: { transform: 'translateX(300%)' },
})
const sweep = stylex.keyframes({
  from: { transform: 'translateX(-100%)' },
  to: { transform: 'translateX(100%)' },
})

/**
 * A thin bar filled to `value`, or with a piece sliding along it when there is work but nothing to
 * measure it by. While `active`, light sweeps over the fill, which glides from one poll to the next.
 */
export function Progress({
  value,
  active,
  tone,
}: {
  value?: number
  active?: boolean
  tone?: 'faint' | 'danger'
}) {
  return (
    <span {...stylex.props(styles.track)}>
      {value === undefined ? (
        <span {...stylex.props(styles.bar, styles.slider)} />
      ) : (
        <span
          {...stylex.props(
            styles.bar,
            active && styles.active,
            tone === 'faint' && styles.faint,
            tone === 'danger' && styles.danger,
          )}
          style={{ width: `${value * 100}%` }}
        >
          {active && <span {...stylex.props(styles.sheen)} />}
        </span>
      )}
    </span>
  )
}

const styles = stylex.create({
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
    overflow: 'hidden',
    backgroundColor: colors.progress,
    transitionProperty: 'width',
    transitionDuration: motion.slow,
    transitionTimingFunction: motion.ease,
  },
  // As long as the wait between polls of the queue.
  active: {
    transitionDuration: '3s',
    transitionTimingFunction: 'linear',
  },
  faint: {
    opacity: 0.35,
  },
  danger: {
    backgroundColor: colors.danger,
  },
  slider: {
    width: '33.4%',
    borderRadius: radii.full,
    animationName: slide,
    animationDuration: '1.4s',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  sheen: {
    display: 'block',
    height: '100%',
    backgroundImage: `linear-gradient(90deg, transparent, ${colors.scrim}, transparent)`,
    animationName: sweep,
    animationDuration: '1.8s',
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  },
})
