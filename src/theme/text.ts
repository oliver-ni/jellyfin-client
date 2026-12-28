import * as stylex from '@stylexjs/stylex'
import { colors, space } from './tokens.stylex'

export const text = stylex.create({
  ellipsis: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  clamp2: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 2,
    overflow: 'hidden',
  },
  clamp3: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 3,
    overflow: 'hidden',
  },
  /** The "·" between inline facts. */
  dot: {
    marginInline: space.sm,
    opacity: 0.5,
  },
})

export const heading = stylex.create({
  section: {
    fontSize: 17,
    fontWeight: 600,
    letterSpacing: '-0.01em',
    color: colors.text,
  },
})
