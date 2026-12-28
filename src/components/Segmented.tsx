import * as stylex from '@stylexjs/stylex'
import type { ReactNode } from 'react'
import { ToggleButton, ToggleButtonGroup, type Key } from 'react-aria-components'
import { focus } from '@/theme/focus'
import { glass } from '@/theme/glass'
import { pill } from '@/theme/pill'
import { colors, motion, radii, space } from '@/theme/tokens.stylex'

export interface SegmentedProps<K extends Key> {
  label: string
  options: readonly { key: K; label: string; icon?: ReactNode }[]
  selected: K
  onChange: (key: K) => void
  /** Overrides for the capsule, e.g. a height to match the controls beside it. */
  style?: stylex.StyleXStyles
}

/** Glass capsule picking one of a few options; one tab stop, arrow keys move between them. */
export function Segmented<K extends Key>({
  label,
  options,
  selected,
  onChange,
  style,
}: SegmentedProps<K>) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[selected]}
      onSelectionChange={(keys) => {
        const next = options.find((o) => keys.has(o.key))
        if (next) onChange(next.key)
      }}
      {...stylex.props(glass.surface, pill.group, styles.group, style)}
    >
      {options.map((o) => (
        <ToggleButton
          key={o.key}
          id={o.key}
          aria-label={o.icon ? o.label : undefined}
          {...stylex.props(
            focus.ring,
            styles.option,
            o.key === selected && styles.selected,
            o.key === selected && pill.selected,
          )}
        >
          <span {...stylex.props(styles.label)}>{o.icon ?? o.label}</span>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}

const styles = stylex.create({
  group: {
    display: 'inline-flex',
    height: 36,
    padding: 3,
    borderRadius: radii.full,
    '--pill-color': colors.accent,
  },
  option: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    height: '100%',
    paddingInline: space.md,
    fontSize: 13,
    fontWeight: 500,
    color: {
      default: colors.textMuted,
      '[data-hovered]': colors.text,
    },
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: radii.full,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transitionProperty: 'color',
    transitionDuration: motion.fast,
  },
  selected: {
    color: {
      default: colors.accentText,
      '[data-hovered]': colors.accentText,
    },
  },
  label: {
    position: 'relative',
    display: 'inline-flex',
  },
})
