import * as stylex from '@stylexjs/stylex'
import { Prohibit } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { RequestButton } from '@/components/RequestButton'
import { playPill } from '@/theme/media'
import { statusPill } from '@/theme/status'
import type { MovieDetails, TvDetails } from './api'
import { requestTitle } from './queries'

/** The button that asks Seerr for a film or some `seasons`, or its refusal of a blocklisted one. */
export function Ask({
  title,
  seasons = [],
  size,
  children = 'Request',
}: {
  title: MovieDetails | TvDetails
  seasons?: number[]
  size: 'sm' | 'lg'
  children?: ReactNode
}) {
  if (title.availability === 'blocklisted') {
    return (
      <span
        {...stylex.props(size === 'lg' ? [playPill.base, playPill.secondary] : statusPill.base)}
      >
        <Prohibit size={size === 'lg' ? 16 : 14} weight="bold" aria-hidden />
        Unavailable
      </span>
    )
  }
  return (
    <RequestButton request={() => requestTitle(title, seasons)} size={size}>
      {children}
    </RequestButton>
  )
}
