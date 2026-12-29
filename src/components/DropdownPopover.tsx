import * as stylex from '@stylexjs/stylex'
import { useContext, useRef, type ReactNode, type RefObject } from 'react'
import { useFocusVisible, useInteractOutside } from 'react-aria'
import {
  OverlayTriggerStateContext,
  Popover,
  PopoverContext,
  useSlottedContext,
} from 'react-aria-components'
import { glass, overlay } from '@/theme/glass'
import { menu } from '@/theme/menu'

/**
 * Popover for toolbar dropdowns. Non-modal, so the click that closes it also reaches what was
 * clicked, such as another dropdown's trigger.
 */
export function DropdownPopover({
  children,
  style,
}: {
  children: ReactNode
  style?: stylex.StyleXStyles
}) {
  const triggerRef = useSlottedContext(PopoverContext)?.triggerRef
  const ref = useRef<HTMLElement>(null)
  const { isFocusVisible } = useFocusVisible()

  return (
    <Popover
      ref={ref}
      isNonModal
      // Called when focus leaves. Tab closes; a press waits for its click, handled below.
      shouldCloseOnInteractOutside={() => isFocusVisible}
      placement="bottom start"
      offset={6}
      maxHeight={360}
      {...stylex.props(glass.panel, overlay.popover, menu.popover, style)}
    >
      <CloseOnOutsideClick popoverRef={ref} triggerRef={triggerRef} />
      {children}
    </Popover>
  )
}

/** React Aria leaves this to a non-modal popover's owner. Rendered inside it to run only while open. */
function CloseOnOutsideClick({
  popoverRef,
  triggerRef,
}: {
  popoverRef: RefObject<HTMLElement | null>
  triggerRef?: RefObject<Element | null>
}) {
  const state = useContext(OverlayTriggerStateContext)
  useInteractOutside({
    ref: popoverRef,
    onInteractOutside: (e) => {
      // React Aria's triggers toggle on touch but only ever open on mouse.
      if (e.pointerType === 'touch' && triggerRef?.current?.contains(e.target as Node)) return
      state?.close()
    },
  })
  return null
}
