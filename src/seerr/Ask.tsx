import * as stylex from '@stylexjs/stylex'
import { CircleNotch, Plus, Prohibit } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Button } from '@/components/Button'
import { playPill } from '@/theme/media'
import { busy } from '@/theme/busy'
import { colors, radii, space } from '@/theme/tokens.stylex'
import type { Title } from './api'
import { requestTitle } from './queries'

/** The button that asks Seerr for a film or some `seasons`, or its refusal of a blocklisted one. */
export function Ask({
  title,
  seasons = [],
  size,
  children = 'Request',
}: {
  title: Title
  seasons?: number[]
  size: 'sm' | 'lg'
  children?: ReactNode
}) {
  const request = useMutation({ mutationFn: () => requestTitle(title, seasons) })
  const lg = size === 'lg'
  if (title.blocklisted) {
    return (
      <span {...stylex.props(lg ? [playPill.base, playPill.secondary] : styles.refusal)}>
        <Prohibit size={lg ? 16 : 14} weight="bold" aria-hidden />
        Unavailable
      </span>
    )
  }
  return (
    <div {...stylex.props(styles.root)}>
      <Button
        variant="primary"
        size={size}
        style={lg && styles.hero}
        isPending={request.isPending}
        onPress={() => request.mutate()}
      >
        {request.isPending ? (
          <CircleNotch size={lg ? 18 : 14} weight="bold" {...stylex.props(busy.spin)} />
        ) : (
          <Plus size={lg ? 18 : 14} weight="bold" />
        )}
        {request.isPending ? 'Requesting…' : children}
      </Button>
      {request.isError && <span {...stylex.props(styles.error)}>{request.error.message}</span>}
    </div>
  )
}

const styles = stylex.create({
  root: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  hero: {
    height: 46,
    borderRadius: radii.full,
  },
  refusal: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.sm,
    height: 32,
    paddingInline: space.md,
    borderRadius: radii.full,
    fontSize: 13,
    fontWeight: 600,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    color: colors.textMuted,
    backgroundColor: colors.surface,
    boxShadow: `inset 0 0 0 1px ${colors.border}`,
  },
  error: {
    fontSize: 13,
    color: colors.danger,
  },
})
