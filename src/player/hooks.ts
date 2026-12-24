import { useEffect, useMemo, useRef, type PointerEvent, type RefObject } from 'react'
import { useStore } from 'zustand'
import type { PlayerEngine } from './engine'
import { flash, usePlayerPrefs, type PlayerStore } from './store'
import type { Segment } from './types'

const IDLE_MS = 2800

/** Shows controls on pointer/keyboard activity and hides them after a pause while playing. */
export function useControlsVisibility(store: PlayerStore) {
  const timer = useRef(0)

  const api = useMemo(() => {
    const pinned = () => {
      const s = store.getState()
      return s.paused || s.waiting || s.menu !== null || s.scrubbing || s.hoveringControls
    }
    const schedule = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        if (pinned()) schedule()
        else store.setState({ controlsVisible: false })
      }, IDLE_MS)
    }
    const show = () => {
      if (!store.getState().controlsVisible) store.setState({ controlsVisible: true })
      schedule()
    }
    return {
      show,
      handlers: {
        onPointerMove: show,
        onPointerDown: show,
        // Touch pointers leave when the finger lifts, which is not the cursor leaving the player.
        onPointerLeave: (e: PointerEvent) => {
          if (e.pointerType === 'touch') return
          window.clearTimeout(timer.current)
          if (!pinned()) store.setState({ controlsVisible: false })
        },
      },
    }
  }, [store])

  // Re-arm the idle timer when something that pins the controls changes.
  useEffect(
    () =>
      store.subscribe((s, prev) => {
        if (
          s.paused !== prev.paused ||
          s.waiting !== prev.waiting ||
          s.menu !== prev.menu ||
          s.scrubbing !== prev.scrubbing ||
          s.hoveringControls !== prev.hoveringControls
        ) {
          api.show()
        }
      }),
    [store, api],
  )
  useEffect(() => {
    document.addEventListener('keydown', api.show, true)
    return () => {
      document.removeEventListener('keydown', api.show, true)
      window.clearTimeout(timer.current)
    }
  }, [api])

  const visible = useStore(store, (s) => s.controlsVisible)
  return { handlers: api.handlers, hidden: !visible }
}

/** Play/pause from the stage or keyboard, with center feedback. */
export function togglePlayback(engine: PlayerEngine, store: PlayerStore) {
  const wasPaused = store.getState().paused
  engine.toggle()
  flash(store, wasPaused ? 'play' : 'pause')
}

export function toggleFullscreen(el: HTMLElement | null) {
  if (!el) return
  if (document.fullscreenElement) void document.exitFullscreen()
  else void el.requestFullscreen().catch(() => undefined)
}

export function useFullscreenState(container: RefObject<HTMLElement | null>, store: PlayerStore) {
  useEffect(() => {
    const onChange = () =>
      store.setState({ fullscreen: document.fullscreenElement === container.current })
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [container, store])
}

export function skipSegment(engine: PlayerEngine, store: PlayerStore, segment: Segment) {
  engine.seek(segment.end)
  // The coarse playhead can still round down to inside the segment.
  store.setState({ activeSegmentId: null })
}

/**
 * Tracks which segment (skip intro, next episode) the playhead is inside, and skips the intro for
 * viewers who always want that.
 */
export function useSegments(
  engine: PlayerEngine,
  store: PlayerStore,
  segments: Segment[] | undefined,
) {
  const skipIntro = usePlayerPrefs((p) => p.skipIntro)
  // Each intro is skipped once per playthrough, so going back to one plays it.
  const skipped = useRef(new Set<string>())
  useEffect(() => {
    const ids = skipped.current
    return () => ids.clear()
  }, [engine])

  useEffect(() => {
    if (!segments?.length) {
      store.setState({ activeSegmentId: null })
      return
    }
    const update = (t: number) => {
      const hit = segments.find((seg) => t >= seg.start && t < seg.end)
      const { scrubbing } = store.getState()
      if (hit?.intro && skipIntro && !scrubbing && !skipped.current.has(hit.id)) {
        skipped.current.add(hit.id)
        skipSegment(engine, store, hit)
        return
      }
      const id = hit?.id ?? null
      if (id !== store.getState().activeSegmentId) store.setState({ activeSegmentId: id })
    }
    update(store.getState().currentTime)
    return store.subscribe((s, prev) => {
      if (s.status === 'ended' && prev.status !== 'ended') skipped.current.clear()
      if (s.currentTime !== prev.currentTime || s.scrubbing !== prev.scrubbing)
        update(s.currentTime)
    })
  }, [engine, store, segments, skipIntro])
}

interface KeyboardActions {
  onBack?: () => void
  onNext?: () => void
}

/** Keys a focused slider uses itself. */
const SLIDER_KEYS = /^(Arrow|Page|Home$|End$)/

/**
 * Player shortcuts. Listens on the document because focus falls back to the body whenever a
 * focused button (Skip intro, Replay) disappears.
 */
export function useKeyboard(
  engine: PlayerEngine,
  store: PlayerStore,
  container: RefObject<HTMLElement | null>,
  actions: KeyboardActions,
) {
  const { onBack, onNext } = actions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target !== document.body && !container.current?.contains(target)) return
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (target.closest('[role="menu"], [role="listbox"], input:not([type="range"])')) return
      if (target.closest('[role="slider"], input') && SLIDER_KEYS.test(e.key)) return
      // Caps Lock changes the letter, not the shortcut.
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const actions = { onBack, onNext }
      if (handleKey(key, e.shiftKey, engine, store, container.current, actions)) e.preventDefault()
    }
    // A clicked button keeps focus, but Space should press it only for someone tabbing around.
    let tabbing = false
    const onPointerDown = () => (tabbing = false)
    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbing = true
      const target = e.target as HTMLElement
      if (e.key !== ' ' || tabbing || !target.closest('button')) return
      if (!container.current?.contains(target)) return
      e.stopPropagation()
      onKeyDown(e)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDownCapture, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDownCapture, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [engine, store, container, onBack, onNext])
}

function handleKey(
  key: string,
  shift: boolean,
  engine: PlayerEngine,
  store: PlayerStore,
  container: HTMLElement | null,
  actions: KeyboardActions,
): boolean {
  switch (key) {
    case ' ':
    case 'k':
      togglePlayback(engine, store)
      return true
    case 'ArrowLeft':
    case 'j': {
      const delta = key === 'j' ? 10 : shift ? 30 : 5
      engine.seekBy(-delta)
      flash(store, 'back', `${delta}`)
      return true
    }
    case 'ArrowRight':
    case 'l': {
      const delta = key === 'l' ? 10 : shift ? 30 : 5
      engine.seekBy(delta)
      flash(store, 'forward', `${delta}`)
      return true
    }
    case 'ArrowUp':
    case 'ArrowDown': {
      const v = Math.min(1, Math.max(0, store.getState().volume + (key === 'ArrowUp' ? 0.1 : -0.1)))
      engine.setVolume(v)
      flash(store, v === 0 ? 'muted' : 'volume', `${Math.round(v * 100)}%`)
      return true
    }
    case 'm':
      engine.toggleMuted()
      flash(store, engine.video?.muted ? 'muted' : 'volume')
      return true
    case 'f':
      toggleFullscreen(container)
      return true
    case 'c':
      store.setState({ menu: store.getState().menu === 'subtitles' ? null : 'subtitles' })
      return true
    case 'Home':
      engine.seek(0)
      return true
    case 'End':
      engine.seek(store.getState().duration)
      return true
    case '<':
      engine.setRate(Math.max(0.25, store.getState().rate - 0.25))
      return true
    case '>':
      engine.setRate(Math.min(3, store.getState().rate + 0.25))
      return true
    case 'n':
      if (shift && actions.onNext) {
        actions.onNext()
        return true
      }
      return false
    case 'Escape':
      if (document.fullscreenElement) {
        void document.exitFullscreen()
        return true
      }
      if (store.getState().menu) {
        store.setState({ menu: null })
        return true
      }
      if (actions.onBack) {
        actions.onBack()
        return true
      }
      return false
    default:
      if (key >= '0' && key <= '9') {
        const d = store.getState().duration
        if (d > 0) engine.seek((d * Number(key)) / 10)
        return true
      }
      return false
  }
}
