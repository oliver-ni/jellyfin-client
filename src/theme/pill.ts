import * as stylex from '@stylexjs/stylex'
import { motion, radii } from './tokens.stylex'

/**
 * Sliding highlight behind a group's selected item: `group` draws it, `selected` marks the item it
 * sits behind. It is placed inside the group, so nothing outside the group can move it.
 */
export const pill = stylex.create({
  group: {
    position: 'relative',
    anchorScope: '--pill',
    '::before': {
      content: '""',
      position: 'absolute',
      positionAnchor: '--pill',
      top: 'anchor(top)',
      left: 'anchor(left)',
      width: 'anchor-size(width)',
      height: 'anchor-size(height)',
      borderRadius: radii.full,
      transitionProperty: 'top, left, width, height',
      transitionDuration: motion.slow,
      transitionTimingFunction: motion.ease,
    },
  },
  selected: {
    anchorName: '--pill',
  },
})
