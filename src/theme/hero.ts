import * as stylex from '@stylexjs/stylex'
import { colors, space } from './tokens.stylex'

/** Artwork and title block shared by the home and detail heroes. */
export const hero = stylex.create({
  art: { position: 'absolute', inset: 0, overflow: 'hidden' },
  title: {
    fontWeight: 700,
    letterSpacing: '-0.03em',
    lineHeight: 1.02,
    color: colors.heroText,
    textWrap: 'balance',
  },
  logo: {
    objectFit: 'contain',
    objectPosition: 'left bottom',
    filter: 'drop-shadow(0 4px 24px rgba(0,0,0,0.5))',
  },
  meta: { fontSize: 14, fontWeight: 500, color: colors.heroTextMuted },
  actions: { display: 'flex', alignItems: 'center', gap: space.md, marginTop: space.sm },
})
