import * as stylex from '@stylexjs/stylex'
import { CaretDown, Check } from '@phosphor-icons/react'
import {
  Button as AriaButton,
  Select as AriaSelect,
  ListBox,
  ListBoxItem,
  SelectValue,
  type Key,
} from 'react-aria-components'
import { colors, space } from '@/theme/tokens.stylex'
import { focus } from '@/theme/focus'
import { DropdownPopover } from '@/components/DropdownPopover'
import { glass } from '@/theme/glass'
import { menu } from '@/theme/menu'
import { toolbarControl } from '@/theme/toolbar'

export interface SelectOption<K extends Key> {
  key: K
  label: string
}

export interface SelectProps<K extends Key> {
  /** Small label rendered before the value, e.g. "Sort". */
  label?: string
  'aria-label': string
  value: K
  options: readonly SelectOption<K>[]
  onChange: (key: K) => void
  onOpenChange?: (isOpen: boolean) => void
}

// Select preserves its collection between opens, so restored focus may not scroll again.
function revealInitialOption(list: HTMLDivElement | null) {
  if (!list) return
  requestAnimationFrame(() => {
    if (!list.isConnected) return
    const option =
      list.querySelector<HTMLElement>('[role="option"][data-focused]') ??
      list.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')
    option?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
}

/** Compact text-style dropdown ("Sort  Recently added ⌄") for toolbars. */
export function Select<K extends Key>({
  label,
  value,
  options,
  onChange,
  onOpenChange,
  ...rest
}: SelectProps<K>) {
  return (
    <AriaSelect
      aria-label={rest['aria-label']}
      selectedKey={value}
      onSelectionChange={(k) => {
        if (k != null) onChange(k as K)
      }}
      onOpenChange={onOpenChange}
      {...stylex.props(styles.root)}
    >
      <AriaButton {...stylex.props(focus.ring, glass.surface, toolbarControl.trigger)}>
        {label && <span {...stylex.props(styles.label)}>{label}</span>}
        <SelectValue {...stylex.props(styles.value)} />
        <CaretDown size={14} {...stylex.props(styles.chevron)} />
      </AriaButton>
      <DropdownPopover style={styles.popover}>
        <ListBox
          ref={revealInitialOption}
          items={options}
          {...stylex.props(menu.list, styles.list)}
        >
          {(opt) => (
            <ListBoxItem id={opt.key} textValue={opt.label} {...stylex.props(menu.item)}>
              {({ isSelected }) => (
                <>
                  <span {...stylex.props(menu.check)}>
                    {isSelected && <Check size={14} weight="bold" />}
                  </span>
                  {opt.label}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </DropdownPopover>
    </AriaSelect>
  )
}

const styles = stylex.create({
  popover: {
    padding: 0,
    overflowY: 'hidden',
  },
  // React Aria uses the listbox's viewport for Page Up/Down navigation.
  list: {
    maxHeight: 'inherit',
    overflowY: 'auto',
    padding: space.xs,
  },
  root: {
    display: 'inline-flex',
  },
  label: {
    color: colors.textFaint,
  },
  value: {
    color: 'inherit',
  },
  chevron: {
    opacity: 0.6,
  },
})
