import * as stylex from '@stylexjs/stylex'
import { SpeakerHigh, SpeakerLow, SpeakerX } from '@phosphor-icons/react'
import { useState } from 'react'
import { Slider } from 'react-aria-components'
import { usePlayerEngine, usePlayerState } from '../context'
import { ControlButton } from './ControlButton'
import { PlayerSliderTrack } from './PlayerSliderTrack'

export function VolumeControl() {
  const engine = usePlayerEngine()
  const volume = usePlayerState((s) => s.volume)
  const muted = usePlayerState((s) => s.muted)
  const [open, setOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  const effective = muted ? 0 : volume
  const Icon = effective === 0 ? SpeakerX : effective < 0.5 ? SpeakerLow : SpeakerHigh
  const expanded = open || focused

  return (
    <div
      {...stylex.props(styles.root)}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onWheel={(e) => {
        e.preventDefault()
        engine.setVolume(volume + (e.deltaY < 0 ? 0.05 : -0.05))
      }}
    >
      <ControlButton
        label={muted ? 'Unmute' : 'Mute'}
        shortcut="M"
        onPress={() => engine.toggleMuted()}
      >
        <Icon size={22} />
      </ControlButton>
      <div {...stylex.props(styles.sliderWrap, expanded && styles.sliderOpen)}>
        <Slider
          aria-label="Volume"
          value={Math.round(effective * 100)}
          minValue={0}
          maxValue={100}
          step={1}
          onChange={(v) => engine.setVolume((Array.isArray(v) ? v[0] : v) / 100)}
          {...stylex.props(styles.slider)}
        >
          <PlayerSliderTrack />
        </Slider>
      </div>
    </div>
  )
}

const styles = stylex.create({
  root: {
    display: 'flex',
    alignItems: 'center',
  },
  sliderWrap: {
    width: 0,
    overflow: 'hidden',
    opacity: 0,
    transitionProperty: 'width, opacity',
    transitionDuration: '200ms',
    transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  },
  sliderOpen: {
    width: 96,
    opacity: 1,
  },
  slider: {
    display: 'flex',
    alignItems: 'center',
    width: 80,
    height: 40,
    marginInline: 8,
    touchAction: 'none',
  },
})
