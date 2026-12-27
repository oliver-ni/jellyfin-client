import { type TargetAndTransition, type Transition, type Variants } from 'motion/react'

/**
 * Spring presets, duration-based and critically damped so everything settles on the same
 * beat. Retargeting mid-flight blends rather than restarting.
 */
export const springs = {
  /** Hover/press feedback, toggles. */
  snappy: { type: 'spring', duration: 0.22, bounce: 0 } satisfies Transition,
  /** Content reveals, tab indicators. */
  gentle: { type: 'spring', duration: 0.3, bounce: 0 } satisfies Transition,
  /** Slight overshoot for state flips (favorite, watched). */
  bouncy: { type: 'spring', duration: 0.32, bounce: 0.3 } satisfies Transition,
} as const

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: springs.gentle },
}

export const pop: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: springs.gentle },
}

/** Exit target for `AnimatePresence`; exits are quicker than entrances. */
export const vanish: TargetAndTransition = { opacity: 0, transition: { duration: 0.15 } }

export const stagger = (delayChildren = 0.03, start = 0): Variants => ({
  hidden: {},
  show: { transition: { delayChildren: start, staggerChildren: delayChildren } },
})

export type MorphShape = 'poster' | 'landscape'
