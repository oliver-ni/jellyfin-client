import * as stylex from '@stylexjs/stylex'
import { useEffect, useState } from 'react'
import { Radio, RadioGroup } from 'react-aria-components'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { backdropImage, logoImage } from '@/lib/images'
import { focus } from '@/theme/focus'
import { carouselMarker } from '@/theme/markers.stylex'
import { colors, motion, radii } from '@/theme/tokens.stylex'
import { Hero } from './Hero'

export interface HeroSlide {
  item: BaseItemDto
  eyebrow: string
}

/** Seconds each slide stays before advancing. */
const DWELL = 8

/**
 * Rotates the home hero through `slides`. The active dot fills over the dwell time and that
 * fill *is* the timer: a CSS animation that pauses while the hero is hovered or focused, and
 * restarts with each new active dot. Under reduced motion it does not run; the dots still select.
 * The dots are one radio group: a single tab stop, arrow keys move between slides.
 */
export function HeroCarousel({ slides }: { slides: readonly HeroSlide[] }) {
  const [selected, setSelected] = useState(0)
  const index = selected < slides.length ? selected : 0
  const slide = slides[index]
  const count = slides.length

  useEffect(() => {
    const next = slides[(index + 1) % count]?.item
    if (!next) return
    for (const url of [backdropImage(next, 1920)?.url, logoImage(next)]) {
      if (url) new Image().src = url
    }
  }, [slides, index, count])

  if (!slide) return null
  return (
    <div {...stylex.props(carouselMarker)}>
      <Hero item={slide.item} eyebrow={slide.eyebrow}>
        {count > 1 && (
          <RadioGroup
            aria-label="Featured"
            orientation="horizontal"
            value={String(index)}
            onChange={(v) => setSelected(Number(v))}
            {...stylex.props(styles.dots)}
          >
            {slides.map((s, i) => {
              const active = i === index
              return (
                <Radio
                  key={s.item.Id}
                  value={String(i)}
                  aria-label={s.item.SeriesName ?? s.item.Name ?? ''}
                  {...stylex.props(focus.ring, styles.dot, stylex.defaultMarker())}
                >
                  <span {...stylex.props(styles.pill, active && styles.pillActive)}>
                    {active && (
                      <span
                        onAnimationEnd={() => setSelected((index + 1) % count)}
                        {...stylex.props(styles.fill)}
                      />
                    )}
                  </span>
                </Radio>
              )
            })}
          </RadioGroup>
        )}
      </Hero>
    </div>
  )
}

const fill = stylex.keyframes({ from: { transform: 'scaleX(0)' } })

const styles = stylex.create({
  dots: {
    display: 'flex',
    alignItems: 'center',
  },
  dot: {
    display: 'grid',
    placeItems: 'center',
    height: 32,
    paddingInline: 5,
    cursor: 'pointer',
    borderRadius: radii.full,
  },
  pill: {
    display: 'block',
    width: 8,
    height: 8,
    borderRadius: radii.full,
    backgroundColor: {
      default: colors.heroBorder,
      [stylex.when.ancestor(':hover')]: colors.heroTextMuted,
    },
    overflow: 'hidden',
    transitionProperty: 'background-color, width',
    transitionDuration: motion.base,
    transitionTimingFunction: motion.ease,
  },
  pillActive: {
    width: 32,
  },
  fill: {
    display: 'block',
    height: '100%',
    backgroundColor: colors.heroText,
    transformOrigin: 'left',
    animationName: {
      default: fill,
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    animationDuration: `${DWELL}s`,
    animationTimingFunction: 'linear',
    animationPlayState: {
      default: 'running',
      '@media (hover: hover)': {
        default: null,
        [stylex.when.ancestor(':hover', carouselMarker)]: 'paused',
      },
      [stylex.when.ancestor(':focus-within', carouselMarker)]: 'paused',
    },
  },
})
