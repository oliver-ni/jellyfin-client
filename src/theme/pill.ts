import * as stylex from '@stylexjs/stylex'
import { motion, radii } from './tokens.stylex'

const ANCHORED = '@supports (anchor-scope: --pill)'

/**
 * Sliding highlight behind a group's selected item: `group` draws it, `selected` marks the item it
 * sits behind, and `--pill-color` on the group colors it. It is placed inside the group, so nothing
 * outside the group can move it. Without anchor positioning (Safari 18), the item colors itself.
 */
export const pill = stylex.create({
  group: {
    position: 'relative',
    anchorScope: '--pill',
    '::before': {
      content: { default: 'none', [ANCHORED]: '""' },
      position: 'absolute',
      positionAnchor: '--pill',
      top: 'anchor(top)',
      left: 'anchor(left)',
      width: 'anchor-size(width)',
      height: 'anchor-size(height)',
      borderRadius: radii.full,
      backgroundColor: 'var(--pill-color)',
      transitionProperty: 'top, left, width, height',
      transitionDuration: motion.slow,
      transitionTimingFunction: motion.ease,
    },
  },
  selected: {
    anchorName: '--pill',
    backgroundColor: { default: 'var(--pill-color)', [ANCHORED]: 'transparent' },
  },
})
