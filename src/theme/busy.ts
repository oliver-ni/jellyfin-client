import * as stylex from '@stylexjs/stylex'

const turn = stylex.keyframes({ to: { rotate: '360deg' } })
const fade = stylex.keyframes({ '50%': { opacity: 0.4 } })

/** Motion for what is at work: a ring that turns or glides between polls, and an icon that pulses. */
export const busy = stylex.create({
  spin: {
    transformBox: 'fill-box',
    transformOrigin: 'center',
    animationName: turn,
    animationDuration: '1.2s',
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  },
  // As long as the wait between polls of the queue.
  glide: {
    transitionProperty: 'stroke-dasharray',
    transitionDuration: '3s',
    transitionTimingFunction: 'linear',
  },
  pulse: {
    animationName: fade,
    animationDuration: '1.8s',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
})
