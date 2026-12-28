import * as stylex from '@stylexjs/stylex'
import { player } from '../tokens.stylex'

export const menuStyles = stylex.create({
  popover: {
    minWidth: 240,
    maxWidth: 360,
    maxHeight: 'min(60vh, 480px)',
    display: 'flex',
    flexDirection: 'column',
    color: player.text,
    fontFamily: player.font,
    backgroundColor: player.surface,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: player.border,
    borderRadius: player.radiusLg,
    boxShadow: player.shadow,
    backdropFilter: 'blur(24px) saturate(1.4)',
    overflow: 'hidden',
    transformOrigin: 'bottom right',
    opacity: { default: 1, '[data-entering]': 0, '[data-exiting]': 0 },
    transform: {
      default: 'translateY(0) scale(1)',
      '[data-entering]': 'translateY(6px) scale(0.98)',
      '[data-exiting]': 'translateY(6px) scale(0.98)',
    },
    transitionProperty: 'opacity, transform',
    transitionDuration: { default: '200ms', '[data-exiting]': '140ms' },
    transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  },
})

export const optionStyles = stylex.create({
  menu: {
    outline: 'none',
    overflowY: 'auto',
    paddingBlock: 6,
  },
  section: {
    paddingBlock: 4,
    borderTopWidth: { default: 1, ':first-child': 0 },
    borderTopStyle: 'solid',
    borderTopColor: player.border,
  },
  header: {
    paddingInline: 14,
    paddingBlock: 8,
    fontSize: 12,
    fontWeight: 500,
    color: player.textFaint,
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginInline: 6,
    paddingInline: 8,
    paddingBlock: 8,
    fontSize: 14,
    lineHeight: 1.25,
    borderRadius: player.radiusSm,
    cursor: 'pointer',
    outline: 'none',
    color: { default: player.textMuted, '[data-selected]': player.text },
    backgroundColor: {
      default: 'transparent',
      '[data-focused]': player.surfaceHover,
      '[data-pressed]': player.surfaceHover,
    },
  },
  check: {
    display: 'grid',
    placeItems: 'center',
    width: 16,
    color: player.accent,
    opacity: 0,
    scale: 0.6,
    transitionProperty: 'opacity, scale',
    transitionDuration: '140ms',
    transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  },
  checkOn: {
    opacity: 1,
    scale: 1,
  },
  itemLabel: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  detail: {
    fontSize: 12,
    color: player.textFaint,
    whiteSpace: 'nowrap',
  },
})
