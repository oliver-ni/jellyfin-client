import * as stylex from '@stylexjs/stylex'
import { Check } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import {
  Header,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  type Key,
} from 'react-aria-components'
import { usePlayerContext, usePlayerState } from '../context'
import type { PlayerMenu } from '../store'
import { menuStyles, optionStyles } from './menu-styles'

interface PlayerMenuTriggerProps {
  id: Exclude<PlayerMenu, null>
  /** The `ControlButton` that opens the menu. */
  children: ReactNode
  menu: ReactNode
}

/** Wraps a control button with a popover menu tracked in the player store (one open at a time). */
export function PlayerMenuTrigger({ id, children, menu }: PlayerMenuTriggerProps) {
  const { store, container } = usePlayerContext()
  const open = usePlayerState((s) => s.menu === id)
  return (
    <MenuTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (next) store.setState({ menu: id })
        else if (store.getState().menu === id) store.setState({ menu: null })
      }}
    >
      {children}
      <Popover
        placement="top end"
        offset={14}
        UNSTABLE_portalContainer={container.current ?? undefined}
        {...stylex.props(menuStyles.popover)}
      >
        {menu}
      </Popover>
    </MenuTrigger>
  )
}

interface OptionRowProps {
  label: string
  selected: boolean
  children?: ReactNode
}

/** Check, label and trailing detail of one option in a player menu. */
export function OptionRow({ label, selected, children }: OptionRowProps) {
  return (
    <>
      <span {...stylex.props(optionStyles.check, selected && optionStyles.checkOn)}>
        <Check size={14} weight="bold" />
      </span>
      <span {...stylex.props(optionStyles.itemLabel)}>{label}</span>
      {children}
    </>
  )
}

interface Option {
  id: string
  label: string
  detail?: string
}

interface OptionSectionProps {
  title: string
  options: Option[]
  selected: string | null
  onSelect: (id: string) => void
}

export function OptionSection({ title, options, selected, onSelect }: OptionSectionProps) {
  // Item ids must be unique across the whole menu, and two sections can share an option id.
  const prefix = `${title}:`
  return (
    <MenuSection
      selectionMode="single"
      selectedKeys={selected ? [prefix + selected] : []}
      onSelectionChange={(keys) => {
        if (keys === 'all') return
        const key = keys.values().next().value as Key | undefined
        if (key != null) onSelect(String(key).slice(prefix.length))
      }}
      {...stylex.props(optionStyles.section)}
    >
      <Header {...stylex.props(optionStyles.header)}>{title}</Header>
      {options.map((opt) => (
        <MenuItem
          key={opt.id}
          id={prefix + opt.id}
          textValue={opt.label}
          {...stylex.props(optionStyles.item)}
        >
          {({ isSelected }) => (
            <OptionRow label={opt.label} selected={isSelected}>
              {opt.detail && <span {...stylex.props(optionStyles.detail)}>{opt.detail}</span>}
            </OptionRow>
          )}
        </MenuItem>
      ))}
    </MenuSection>
  )
}

interface ToggleSectionProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** A single on/off option rendered like the other sections, with the check as its state. */
export function ToggleSection({ label, checked, onChange }: ToggleSectionProps) {
  return (
    <MenuSection
      selectionMode="multiple"
      selectedKeys={checked ? [label] : []}
      onSelectionChange={(keys) => onChange(keys === 'all' || keys.has(label))}
      {...stylex.props(optionStyles.section)}
    >
      <MenuItem id={label} textValue={label} {...stylex.props(optionStyles.item)}>
        {({ isSelected }) => <OptionRow label={label} selected={isSelected} />}
      </MenuItem>
    </MenuSection>
  )
}

export function PlayerMenuList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <Menu aria-label={label} {...stylex.props(optionStyles.menu)}>
      {children}
    </Menu>
  )
}
