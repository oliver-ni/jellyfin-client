import * as stylex from '@stylexjs/stylex'
import { CaretLeft, CaretRight, Check, Minus, Plus, Subtitles } from '@phosphor-icons/react'
import { useState } from 'react'
import {
  Button,
  Dialog,
  DialogTrigger,
  Group,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  NumberField,
  Popover,
  Slider,
  SliderOutput,
} from 'react-aria-components'
import { usePlayerContext, usePlayerState } from '../context'
import { SUBTITLE_DEFAULTS, type SubtitleEdge, type SubtitleFont, usePlayerPrefs } from '../store'
import { player } from '../tokens.stylex'
import { ControlButton } from './ControlButton'
import { menuStyles, optionStyles } from './menu-styles'
import { PlayerSliderTrack } from './PlayerSliderTrack'

const OFF = 'off'
const DEFAULT = 'default'
const FONTS: Choice<SubtitleFont>[] = [
  { id: DEFAULT, label: 'Default' },
  { id: 'sans', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' },
]
const COLORS: Choice<string>[] = [
  { id: DEFAULT, label: 'Default' },
  { id: '#ffffff', label: 'White', swatch: '#ffffff' },
  { id: '#ffe14d', label: 'Yellow', swatch: '#ffe14d' },
  { id: '#7fe0ff', label: 'Cyan', swatch: '#7fe0ff' },
  { id: '#8df08d', label: 'Green', swatch: '#8df08d' },
]
const EDGES: Choice<SubtitleEdge>[] = [
  { id: DEFAULT, label: 'Default' },
  { id: 'outline', label: 'Outline' },
  { id: 'box', label: 'Box' },
]

/** Subtitle track list, with a second page for the selected track's look and timing. */
export function SubtitleMenu({ onChange }: { onChange?: (id: string | null) => void }) {
  const { store, source, container } = usePlayerContext()
  const open = usePlayerState((s) => s.menu === 'subtitles')
  const trackId = usePlayerState((s) => s.subtitleTrackId)
  const kind = source.subtitleTracks.find((t) => t.id === trackId)?.kind
  // Burned-in tracks are part of the picture, so nothing here can change them.
  const adjustable = kind === 'vtt' || kind === 'ass'
  const [adjusting, setAdjusting] = useState(false)
  const tracks = [{ id: OFF, label: 'Off' }, ...source.subtitleTracks]

  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (next) {
          setAdjusting(false)
          store.setState({ menu: 'subtitles' })
        } else if (store.getState().menu === 'subtitles') {
          store.setState({ menu: null })
        }
      }}
    >
      <ControlButton label="Subtitles" shortcut="C" active={trackId !== null}>
        <Subtitles size={22} />
      </ControlButton>
      <Popover
        placement="top end"
        offset={14}
        UNSTABLE_portalContainer={container.current ?? undefined}
        {...stylex.props(menuStyles.popover, styles.popover)}
      >
        <Dialog aria-label="Subtitles" {...stylex.props(styles.dialog)}>
          {adjusting && adjustable ? (
            <Options onBack={() => setAdjusting(false)} />
          ) : (
            <>
              <OptionList
                label="Subtitle track"
                options={tracks}
                selected={trackId ?? OFF}
                onSelect={(id) => {
                  // The delay corrects one track's timing.
                  if (id !== trackId) store.setState({ subtitleDelay: 0 })
                  onChange?.(id === OFF ? null : id)
                }}
              />
              {adjustable && (
                <Button onPress={() => setAdjusting(true)} {...stylex.props(styles.more)}>
                  Options
                  <CaretRight size={14} weight="bold" />
                </Button>
              )}
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

interface Option {
  id: string
  label: string
  /** Shown as a dot of this color. */
  swatch?: string
}

interface OptionListProps {
  label: string
  options: readonly Option[]
  selected: string
  onSelect: (id: string) => void
}

function OptionList({ label, options, selected, onSelect }: OptionListProps) {
  return (
    <ListBox
      aria-label={label}
      autoFocus
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[selected]}
      onSelectionChange={(keys) => {
        if (keys !== 'all') onSelect(String(keys.values().next().value))
      }}
      {...stylex.props(styles.list)}
    >
      {options.map((o) => (
        <ListBoxItem key={o.id} id={o.id} textValue={o.label} {...stylex.props(optionStyles.item)}>
          {({ isSelected }) => (
            <>
              <span {...stylex.props(optionStyles.check, isSelected && optionStyles.checkOn)}>
                <Check size={14} weight="bold" />
              </span>
              <span {...stylex.props(optionStyles.itemLabel)}>{o.label}</span>
              {o.swatch && <Swatch color={o.swatch} />}
            </>
          )}
        </ListBoxItem>
      ))}
    </ListBox>
  )
}

function Swatch({ color }: { color: string }) {
  return <span {...stylex.props(styles.swatch)} style={{ backgroundColor: color }} />
}

/** Look and timing of the selected track. */
function Options({ onBack }: { onBack: () => void }) {
  const { store } = usePlayerContext()
  const prefs = usePlayerPrefs()
  const delay = usePlayerState((s) => s.subtitleDelay)
  const [listed, setListed] = useState<string | null>(null)
  // Coming back from a list returns focus to the row that opened it.
  const [lastListed, setLastListed] = useState<string | null>(null)

  const choices = [
    choice('Font', FONTS, prefs.subtitleFont, (subtitleFont) => prefs.set({ subtitleFont })),
    choice('Color', COLORS, prefs.subtitleColor, (subtitleColor) => prefs.set({ subtitleColor })),
    choice('Style', EDGES, prefs.subtitleEdge, (subtitleEdge) => prefs.set({ subtitleEdge })),
  ]
  const list = choices.find((c) => c.label === listed)

  if (list) {
    return (
      <>
        <div {...stylex.props(styles.header, styles.listHeader)}>
          <BackButton onPress={() => setListed(null)}>{list.label}</BackButton>
        </div>
        <OptionList {...list} />
      </>
    )
  }

  return (
    <div {...stylex.props(styles.options)}>
      <div {...stylex.props(styles.header)}>
        <BackButton autoFocus={!lastListed} onPress={onBack}>
          Options
        </BackButton>
        <Button
          onPress={() => {
            prefs.set(SUBTITLE_DEFAULTS)
            store.setState({ subtitleDelay: 0 })
          }}
          {...stylex.props(styles.reset)}
        >
          Reset
        </Button>
      </div>
      <PercentSlider
        label="Size"
        min={0.5}
        max={2.5}
        value={prefs.subtitleScale}
        onChange={(subtitleScale) => prefs.set({ subtitleScale })}
      />
      <PercentSlider
        label="Height"
        min={0}
        max={0.5}
        value={prefs.subtitleLift}
        onChange={(subtitleLift) => prefs.set({ subtitleLift })}
      />
      {choices.map(({ label, options, selected }) => {
        const current = options.find((o) => o.id === selected)
        return (
          <Button
            key={label}
            autoFocus={label === lastListed}
            onPress={() => {
              setListed(label)
              setLastListed(label)
            }}
            {...stylex.props(styles.row, styles.choice)}
          >
            <span {...stylex.props(styles.label)}>{label}</span>
            <span {...stylex.props(styles.current)}>
              {current?.swatch && <Swatch color={current.swatch} />}
              {current?.label}
            </span>
            <CaretRight size={14} weight="bold" />
          </Button>
        )
      })}
      <NumberField
        value={delay}
        onChange={(v) => store.setState({ subtitleDelay: Number.isNaN(v) ? 0 : v })}
        minValue={-60}
        maxValue={60}
        step={0.1}
        formatOptions={DELAY_FORMAT}
        {...stylex.props(styles.row)}
      >
        <Label {...stylex.props(styles.label)}>Delay</Label>
        <Group {...stylex.props(styles.stepper)}>
          <ControlButton slot="decrement" label="Decrease delay" size="sm">
            <Minus size={16} />
          </ControlButton>
          <Input {...stylex.props(styles.delay)} />
          <ControlButton slot="increment" label="Increase delay" size="sm">
            <Plus size={16} />
          </ControlButton>
        </Group>
      </NumberField>
    </div>
  )
}

const DELAY_FORMAT: Intl.NumberFormatOptions = {
  style: 'unit',
  unit: 'second',
  unitDisplay: 'narrow',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
}

interface Choice<T extends string> extends Option {
  id: T | typeof DEFAULT
}

/** List of values for a preference that is null at its default. */
function choice<T extends string>(
  label: string,
  options: Choice<T>[],
  value: T | null,
  onChange: (value: T | null) => void,
): OptionListProps {
  return {
    label,
    options,
    selected: value ?? DEFAULT,
    onSelect: (id) => onChange(id === DEFAULT ? null : (id as T)),
  }
}

interface BackButtonProps {
  autoFocus?: boolean
  onPress: () => void
  /** Title of the page it leaves. */
  children: string
}

function BackButton({ autoFocus, onPress, children }: BackButtonProps) {
  return (
    <Button
      autoFocus={autoFocus}
      aria-label="Back"
      onPress={onPress}
      {...stylex.props(styles.back)}
    >
      <CaretLeft size={14} weight="bold" />
      {children}
    </Button>
  )
}

interface PercentSliderProps {
  label: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}

function PercentSlider({ label, min, max, value, onChange }: PercentSliderProps) {
  return (
    <Slider
      minValue={min}
      maxValue={max}
      step={0.05}
      value={value}
      onChange={onChange}
      formatOptions={{ style: 'percent' }}
      {...stylex.props(styles.row)}
    >
      <Label {...stylex.props(styles.label)}>{label}</Label>
      <div {...stylex.props(styles.slider)}>
        <PlayerSliderTrack />
      </div>
      <SliderOutput {...stylex.props(styles.value)} />
    </Slider>
  )
}

const styles = stylex.create({
  popover: {
    width: 340,
    maxWidth: 'calc(100vw - 24px)',
    maxHeight: 'min(70vh, 520px)',
  },
  dialog: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    overflowY: 'auto',
    outline: 'none',
  },
  list: {
    flexShrink: 1,
    minHeight: 84,
    overflowY: 'auto',
    paddingBlock: 6,
    outline: 'none',
  },
  more: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    height: 44,
    paddingInline: 14,
    fontFamily: 'inherit',
    fontSize: 14,
    color: player.text,
    backgroundColor: { default: 'transparent', '[data-hovered]': player.controlHover },
    borderWidth: 0,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: player.border,
    cursor: 'pointer',
    outlineStyle: { default: 'none', '[data-focus-visible]': 'solid' },
    outlineWidth: 2,
    outlineColor: player.focusRing,
    outlineOffset: -2,
  },
  options: {
    display: 'flex',
    flexDirection: 'column',
    paddingInline: 14,
    paddingBlock: 8,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    height: 36,
  },
  listHeader: {
    marginTop: 8,
    paddingInline: 14,
  },
  back: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    height: 28,
    marginLeft: -6,
    paddingInline: 6,
    fontFamily: 'inherit',
    fontSize: 14,
    fontWeight: 600,
    color: player.text,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: player.radiusSm,
    cursor: 'pointer',
    outlineStyle: { default: 'none', '[data-focus-visible]': 'solid' },
    outlineWidth: 2,
    outlineColor: player.focusRing,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    flexShrink: 0,
    gap: 12,
    height: 36,
    fontSize: 14,
  },
  label: {
    width: 56,
    flexShrink: 0,
  },
  value: {
    width: 42,
    flexShrink: 0,
    textAlign: 'right',
    fontSize: 13,
    color: player.textMuted,
    fontVariantNumeric: 'tabular-nums',
  },
  slider: {
    flex: 1,
    touchAction: 'none',
  },
  choice: {
    textAlign: 'left',
    marginInline: -8,
    paddingInline: 8,
    fontFamily: 'inherit',
    color: player.text,
    backgroundColor: {
      default: 'transparent',
      '[data-hovered]': player.surfaceHover,
      '[data-pressed]': player.surfaceHover,
    },
    borderWidth: 0,
    borderRadius: player.radiusSm,
    cursor: 'pointer',
    outlineStyle: { default: 'none', '[data-focus-visible]': 'solid' },
    outlineWidth: 2,
    outlineColor: player.focusRing,
    outlineOffset: -2,
  },
  current: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    fontSize: 13,
    color: player.textMuted,
  },
  swatch: {
    flexShrink: 0,
    width: 12,
    height: 12,
    borderRadius: '50%',
  },
  stepper: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  delay: {
    width: 64,
    padding: 0,
    height: 28,
    textAlign: 'center',
    fontFamily: 'inherit',
    fontSize: 13,
    fontVariantNumeric: 'tabular-nums',
    color: player.text,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: player.radiusSm,
    outlineStyle: { default: 'none', '[data-focused]': 'solid' },
    outlineWidth: 1,
    outlineColor: player.focusRing,
  },
  reset: {
    height: 28,
    marginRight: -8,
    paddingInline: 8,
    fontFamily: 'inherit',
    fontSize: 13,
    color: { default: player.textMuted, '[data-hovered]': player.text },
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: player.radiusSm,
    cursor: 'pointer',
    outlineStyle: { default: 'none', '[data-focus-visible]': 'solid' },
    outlineWidth: 2,
    outlineColor: player.focusRing,
  },
})
