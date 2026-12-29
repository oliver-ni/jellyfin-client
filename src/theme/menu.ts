import * as stylex from '@stylexjs/stylex'
import { colors, radii, space } from './tokens.stylex'

/** Compose `popover` over `glass.panel`; pass maxHeight to Popover, which sets it inline. */
export const menu = stylex.create({
  popover: {
    minWidth: 180,
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    borderRadius: radii.lg,
    padding: space.xs,
    outline: 'none',
  },
  list: {
    outline: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    paddingInline: space.md,
    paddingBlock: 7,
    fontSize: 13,
    color: colors.text,
    borderRadius: radii.sm,
    cursor: 'pointer',
    outline: 'none',
    backgroundColor: {
      default: 'transparent',
      '[data-focused]': colors.surfaceHover,
    },
  },
  check: {
    display: 'grid',
    placeItems: 'center',
    width: 16,
    color: colors.textMuted,
  },
  separator: {
    height: 1,
    marginBlock: space.xs,
    backgroundColor: colors.border,
  },
})
