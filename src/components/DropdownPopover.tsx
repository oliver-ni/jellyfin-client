import * as stylex from '@stylexjs/stylex'
import { useContext, useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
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
  const state = useContext(OverlayTriggerStateContext)
  const triggerRef = useSlottedContext(PopoverContext)?.triggerRef
  const ref = useRef<HTMLElement>(null)
  const isOpen = state?.isOpen
  const close = useEffectEvent(() => state?.close())

  // React Aria leaves presses outside a non-modal popover to its owner. Acting on the click, and
  // only when its press began while open, keeps the press that opened the popover from closing it.
  useEffect(() => {
    if (!isOpen) return
    let pressedOutside = false
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      // React Aria's triggers toggle on touch but only ever open on mouse.
      const togglesItself = e.pointerType === 'touch' && triggerRef?.current?.contains(target)
      pressedOutside = !ref.current?.contains(target) && !togglesItself
    }
    const onClick = () => {
      if (pressedOutside) close()
      pressedOutside = false
    }
    // With no items to focus, focus stays on the trigger, where the popover never sees Escape.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('click', onClick, true)
    }
  }, [isOpen, triggerRef])

  return (
    <Popover
      ref={ref}
      isNonModal
      isOpen={isOpen}
      onOpenChange={() => {
        // Scrolling closes the popover, except when picking a filter resets the page to the top.
        // That moves a sticky trigger, and React Aria only repositions on resize.
        if (window.event?.type === 'scroll' && window.scrollY === 0) {
          window.dispatchEvent(new Event('resize'))
        } else {
          state?.close()
        }
      }}
      // Pressing the trigger focuses it, which must not close the popover before the click does.
      shouldCloseOnInteractOutside={(target) => !triggerRef?.current?.contains(target)}
      placement="bottom start"
      offset={6}
      maxHeight={360}
      {...stylex.props(glass.panel, overlay.popover, menu.popover, style)}
    >
      {children}
    </Popover>
  )
}
