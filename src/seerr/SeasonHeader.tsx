import * as stylex from '@stylexjs/stylex'
import type { ReactNode } from 'react'
import { leading, open } from '@/arr/state'
import { HereCount, Standing } from '@/components/Standing'
import { episodes } from '@/lib/format'
import type { SeasonEntry } from '@/lib/seasons'
import { colors, space } from '@/theme/tokens.stylex'

/**
 * The line over a season's episodes while some of it isn't here: how long it is, unless the
 * standing counts what's here out of that, and to the right where the rest stands, or the
 * caller's `request` when asking is what's left to do. Downloads have a button of their own.
 */
export function SeasonHeader({ entry, request }: { entry: SeasonEntry; request?: ReactNode }) {
  const { standing, episodeCount, item } = entry
  if (!standing || (leading(standing.counts) === 'here' && !standing.working)) return null
  const downloading = leading(standing.counts) === 'downloading'
  if (downloading && item && !standing.searches.length) return null
  return (
    <div {...stylex.props(styles.root)}>
      <p {...stylex.props(styles.meta)}>
        {downloading && <HereCount standing={standing} />}
        {downloading && !item && ' · '}
        {[
          !downloading && !standing.counts.here && episodeCount && episodes(episodeCount),
          !item && 'Not in your library',
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {open(standing) ? request : !downloading && <Standing standing={standing} />}
    </div>
  )
}

const styles = stylex.create({
  root: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.md,
    minHeight: 32,
  },
  meta: {
    fontSize: 15,
    color: colors.textMuted,
  },
})
