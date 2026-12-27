import { animate } from 'motion/react'
import { useCallback, useRef } from 'react'
import { springs } from '@/lib/motion'

const REST = '0px 0px 0px 0px'

/** Distance of `a`'s top, right, bottom and left edges inside `b`'s. */
function insetWithin(a: Element, b: Element): number[] {
  const from = a.getBoundingClientRect()
  const to = b.getBoundingClientRect()
  return [from.top - to.top, to.right - from.right, to.bottom - from.bottom, from.left - to.left]
}

/**
 * Ref for the pill behind a group's selected item: an absolute, `inset: 0` child rendered only in
 * that item. It slides over when the selection moves to another item, and never otherwise. Both
 * items are measured at the same moment, so scroll or layout shifts around the group cancel out.
 */
export function useSlidingPill() {
  const origin = useRef<{ item: Element; inset: number[] }>(null)
  return useCallback((el: HTMLElement) => {
    const item = el.parentElement!
    const from = origin.current
    let controls: ReturnType<typeof animate> | undefined
    if (from?.item.isConnected && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start = insetWithin(from.item, item)
        .map((edge, i) => `${edge + from.inset[i]}px`)
        .join(' ')
      el.style.inset = start
      controls = animate(el, { inset: [start, REST] }, springs.gentle)
    }
    return () => {
      const left = { item, inset: insetWithin(el, item) }
      controls?.stop()
      origin.current = left
      // The next item's pill mounts in this same commit; a later one has nothing to slide from.
      queueMicrotask(() => {
        if (origin.current === left) origin.current = null
      })
    }
  }, [])
}
