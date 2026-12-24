import { create, createStore, type StoreApi } from 'zustand'
import { persist } from 'zustand/middleware'

export type PlayerStatus = 'idle' | 'loading' | 'ready' | 'ended' | 'error'
export type PlayerMenu = 'audio' | 'subtitles' | 'settings' | null
export type FlashKind = 'play' | 'pause' | 'back' | 'forward' | 'volume' | 'muted'
export interface Flash {
  id: number
  kind: FlashKind
  text?: string
}

export interface PlayerState {
  status: PlayerStatus
  error: string | null
  paused: boolean
  /** Stalled waiting for data while the user expects playback. */
  waiting: boolean
  seeking: boolean
  duration: number
  /** Coarse playhead (whole seconds); the scrubber reads the MotionValue instead. */
  currentTime: number
  buffered: ReadonlyArray<readonly [number, number]>
  volume: number
  muted: boolean
  rate: number
  fullscreen: boolean
  pip: boolean
  controlsVisible: boolean
  hoveringControls: boolean
  menu: PlayerMenu
  scrubbing: boolean
  audioTrackId: string | null
  subtitleTrackId: string | null
  /** Seconds the subtitles are shown late (or early, when negative); fixes one file's timing. */
  subtitleDelay: number
  /** Segment currently offering an action (skip intro, next episode), if any. */
  activeSegmentId: string | null
  /** Transient center feedback for keyboard/tap actions. */
  flash: Flash | null
}

let flashId = 0
export function flash(store: PlayerStore, kind: FlashKind, text?: string) {
  store.setState({ flash: { id: ++flashId, kind, text } })
}

export type PlayerStore = StoreApi<PlayerState>

export function createPlayerStore(initial: Partial<PlayerState> = {}): PlayerStore {
  return createStore<PlayerState>(() => ({
    status: 'idle',
    error: null,
    paused: true,
    waiting: false,
    seeking: false,
    duration: 0,
    currentTime: 0,
    buffered: [],
    volume: 1,
    muted: false,
    rate: 1,
    fullscreen: false,
    pip: false,
    controlsVisible: true,
    hoveringControls: false,
    menu: null,
    scrubbing: false,
    audioTrackId: null,
    subtitleTrackId: null,
    subtitleDelay: 0,
    activeSegmentId: null,
    flash: null,
    ...initial,
  }))
}

export type SubtitleFont = 'sans' | 'serif' | 'mono'
export type SubtitleEdge = 'outline' | 'box'

export interface PlayerPrefs {
  volume: number
  muted: boolean
  rate: number
  autoplayNext: boolean
  skipIntro: boolean
  subtitleScale: number
  /** How far subtitles sit above their usual place, as a fraction of the height. */
  subtitleLift: number
  /** Null, here and below, keeps the track's own look, or ours for plain-text subtitles. */
  subtitleFont: SubtitleFont | null
  /** `#rrggbb` */
  subtitleColor: string | null
  subtitleEdge: SubtitleEdge | null
  set: (patch: Partial<Omit<PlayerPrefs, 'set'>>) => void
}

export const SUBTITLE_DEFAULTS = {
  subtitleScale: 1,
  subtitleLift: 0,
  subtitleFont: null,
  subtitleColor: null,
  subtitleEdge: null,
}

export const usePlayerPrefs = create<PlayerPrefs>()(
  persist(
    (set) => ({
      volume: 1,
      muted: false,
      rate: 1,
      autoplayNext: true,
      skipIntro: false,
      ...SUBTITLE_DEFAULTS,
      set: (patch) => set(patch),
    }),
    {
      name: 'player.prefs',
      partialize: ({ set: _set, ...rest }) => rest,
    },
  ),
)
