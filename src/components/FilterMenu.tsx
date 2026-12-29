import * as stylex from '@stylexjs/stylex'
import { CaretDown, Check } from '@phosphor-icons/react'
import { useRef } from 'react'
import {
  Button as AriaButton,
  Menu,
  MenuItem,
  MenuTrigger,
  ToggleButton,
  type Key,
} from 'react-aria-components'
import { colors, radii, space } from '@/theme/tokens.stylex'
import { focus } from '@/theme/focus'
import { DropdownPopover } from '@/components/DropdownPopover'
import { glass } from '@/theme/glass'
import { menu } from '@/theme/menu'
import { toolbarControl } from '@/theme/toolbar'

export interface FilterMenuProps<K extends Key> {
  label: string
  options: readonly { key: K; label: string }[]
  selected: readonly K[]
  onChange: (keys: K[]) => void
  onOpenChange: (isOpen: boolean) => void
}

/** Multi-select dropdown for a filter facet (genres, years). Shows a count badge when active. */
export function FilterMenu<K extends Key>({
  label,
  options,
  selected,
  onChange,
  onOpenChange,
}: FilterMenuProps<K>) {
  const active = selected.length > 0
  const menuRef = useRef<HTMLDivElement>(null)
  const clear = () => {
    onChange([])
    // The clear button is about to unmount; without focus in the menu, Escape wouldn't close it.
    menuRef.current?.focus()
  }

  return (
    <MenuTrigger onOpenChange={onOpenChange}>
      <AriaButton
        {...stylex.props(
          focus.ring,
          glass.surface,
          toolbarControl.trigger,
          active && toolbarControl.selected,
        )}
      >
        {label}
        {active && <span {...stylex.props(styles.badge)}>{selected.length}</span>}
        <CaretDown size={14} {...stylex.props(styles.chevron)} />
      </AriaButton>
      <DropdownPopover>
        <Menu
          ref={menuRef}
          items={options}
          renderEmptyState={() => <div {...stylex.props(styles.empty)}>Nothing to filter by</div>}
          selectionMode="multiple"
          selectedKeys={selected}
          onSelectionChange={(keys) => {
            if (keys === 'all') onChange(options.map((o) => o.key))
            else onChange([...keys] as K[])
          }}
          {...stylex.props(menu.list)}
        >
          {(opt) => (
            <MenuItem id={opt.key} textValue={opt.label} {...stylex.props(menu.item)}>
              {({ isSelected }) => (
                <>
                  <span {...stylex.props(menu.check)}>
                    {isSelected && <Check size={14} weight="bold" />}
                  </span>
                  {opt.label}
                </>
              )}
            </MenuItem>
          )}
        </Menu>
        {active && (
          <button type="button" onClick={clear} {...stylex.props(styles.clear)}>
            Clear
          </button>
        )}
      </DropdownPopover>
    </MenuTrigger>
  )
}

export interface FilterToggleProps {
  children: string
  selected: boolean
  onChange: (selected: boolean) => void
}

/** Boolean filter chip (Unplayed, Favorites). */
export function FilterToggle({ children, selected, onChange }: FilterToggleProps) {
  return (
    <ToggleButton
      isSelected={selected}
      onChange={onChange}
      {...stylex.props(
        focus.ring,
        glass.surface,
        toolbarControl.trigger,
        selected && toolbarControl.selected,
      )}
    >
      {children}
    </ToggleButton>
  )
}

const styles = stylex.create({
  badge: {
    display: 'grid',
    placeItems: 'center',
    minWidth: 18,
    height: 18,
    paddingInline: 5,
    marginLeft: 2,
    fontSize: 11,
    fontWeight: 600,
    color: colors.accent,
    backgroundColor: colors.accentText,
    borderRadius: radii.full,
  },
  chevron: {
    opacity: 0.6,
  },
  empty: {
    paddingInline: space.md,
    paddingBlock: space.sm,
    fontSize: 13,
    color: colors.textMuted,
  },
  clear: {
    width: '100%',
    marginTop: space.xs,
    paddingBlock: 7,
    fontSize: 12,
    fontWeight: 500,
    color: colors.textMuted,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
    borderRadius: 0,
    cursor: 'pointer',
    backgroundColor: 'transparent',
  },
})
