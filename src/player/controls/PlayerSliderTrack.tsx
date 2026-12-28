import * as stylex from '@stylexjs/stylex'
import { SliderThumb, SliderTrack } from 'react-aria-components'
import { player } from '../tokens.stylex'

/** Track, fill and thumb for a React Aria `Slider` in the player. */
export function PlayerSliderTrack() {
  return (
    <SliderTrack {...stylex.props(styles.track)}>
      {({ state }) => (
        <>
          <div
            {...stylex.props(styles.fill)}
            style={{ width: `${state.getThumbPercent(0) * 100}%` }}
          />
          <SliderThumb {...stylex.props(styles.thumb)} />
        </>
      )}
    </SliderTrack>
  )
}

const styles = stylex.create({
  track: {
    position: 'relative',
    width: '100%',
    height: 20,
    display: 'flex',
    alignItems: 'center',
    '::before': {
      content: '""',
      position: 'absolute',
      left: 0,
      right: 0,
      height: 3,
      borderRadius: 2,
      backgroundColor: player.track,
    },
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: player.accent,
  },
  thumb: {
    top: '50%',
    width: 12,
    height: 12,
    borderRadius: '50%',
    backgroundColor: player.accent,
    boxShadow: '0 1px 4px rgba(0,0,0,0.5)',
    outlineStyle: { default: 'none', '[data-focus-visible]': 'solid' },
    outlineWidth: 2,
    outlineColor: player.focusRing,
    outlineOffset: 2,
    transitionProperty: 'scale',
    transitionDuration: '120ms',
    transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
    scale: { default: 1, '[data-dragging]': 1.15 },
  },
})
