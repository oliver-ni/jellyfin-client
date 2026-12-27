import { useSyncExternalStore } from 'react'
import type { MorphShape } from '@/lib/motion'

let pressed: { name: string; src: string | null } | null = null
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Shared-element morph between routes, run by the browser's view transition: the artwork of
 * the card last pressed and the artwork it opens carry the same `view-transition-name`, so one
 * grows into the other, and back again on the way back. Only that one item is named: names
 * must be unique on a page, and a page with the same item twice in one shape just cross-fades.
 */
export function useMorph(itemId: string | undefined, shape: MorphShape) {
  const name = itemId ? `morph-${shape}-${itemId}` : null
  const current = useSyncExternalStore(subscribe, () => pressed)
  const active = name !== null && current?.name === name
  return {
    active,
    style: active ? { viewTransitionName: name } : undefined,
    /** Image the pressed card was showing, a stand-in while the target's own loads. */
    src: active ? current.src : null,
    press: (src: string | null | undefined) => {
      if (!name) return
      pressed = { name, src: src ?? null }
      for (const listener of listeners) listener()
    },
  }
}
