import * as stylex from '@stylexjs/stylex'
import type JASSUB from 'jassub'
import { useMotionValueEvent } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { usePlayerContext, usePlayerState } from '../context'
import { type PlayerPrefs, usePlayerPrefs } from '../store'
import { player } from '../tokens.stylex'
import { adjustAss, type AssAdjustments } from './ass'
import { ASS_FONTS, CSS_FONTS } from './fonts'
import { createAssRenderer, drawPausedFrame, loadAssFonts, setAssDelay } from './jassub'
import { cuesAt, parseVtt, type Cue } from './vtt'

/** Renders the selected subtitle track: VTT as styled text, ASS/SSA through libass. */
export function Subtitles() {
  const { source } = usePlayerContext()
  const id = usePlayerState((s) => s.subtitleTrackId)
  const track = id ? source.subtitleTracks.find((t) => t.id === id) : undefined
  if (!track || !track.url) return null
  if (track.kind === 'ass')
    return <AssSubtitles key={track.id} url={track.url} fonts={track.fonts} />
  if (track.kind === 'vtt') return <VttSubtitles key={track.id} url={track.url} />
  return null
}

function VttSubtitles({ url }: { url: string }) {
  const { time } = usePlayerContext()
  const controlsVisible = usePlayerState((s) => s.controlsVisible)
  const scale = usePlayerPrefs((p) => p.subtitleScale)
  const lift = usePlayerPrefs((p) => p.subtitleLift)
  const font = usePlayerPrefs((p) => p.subtitleFont)
  const color = usePlayerPrefs((p) => p.subtitleColor)
  const edge = usePlayerPrefs((p) => p.subtitleEdge)
  const delay = usePlayerState((s) => s.subtitleDelay)
  const [cues, setCues] = useState<Cue[]>([])
  const [active, setActive] = useState<Cue[]>([])
  const last = useRef('')

  useEffect(() => {
    const ctrl = new AbortController()
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((text) => setCues(parseVtt(text)))
      .catch(() => setCues([]))
    return () => ctrl.abort()
  }, [url])

  const update = useCallback(
    (t: number) => {
      const next = cuesAt(cues, t - delay)
      const key = next.map((c) => c.lines.join('\n')).join('\n\n')
      if (key !== last.current) {
        last.current = key
        setActive(next)
      }
    },
    [cues, delay],
  )
  useMotionValueEvent(time, 'change', update)
  useEffect(() => update(time.get()), [update, time])

  if (active.length === 0) return null
  return (
    <div
      {...stylex.props(styles.vttLayer)}
      style={{
        fontSize: `calc(max(18px, 4.6vmin) * ${scale})`,
        fontFamily: CSS_FONTS[font ?? 'sans'],
        color: color ?? undefined,
        bottom: `max(${6 + lift * 100}%, ${controlsVisible ? 96 : 0}px)`,
      }}
    >
      {active.map((cue, i) => (
        <div key={i} {...stylex.props(styles.cue)}>
          {cue.lines.map((line, j) => (
            <span
              key={j}
              {...stylex.props(styles.line, edge === 'box' ? styles.box : styles.outline)}
            >
              {line}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

const assAdjustments = (p: PlayerPrefs): AssAdjustments => ({
  scale: p.subtitleScale,
  lift: p.subtitleLift,
  font: p.subtitleFont && ASS_FONTS[p.subtitleFont],
  color: p.subtitleColor,
  edge: p.subtitleEdge,
})

function AssSubtitles({ url, fonts }: { url: string; fonts?: string[] }) {
  const { engine } = usePlayerContext()
  const hostRef = useRef<HTMLDivElement>(null)
  const fontKey = (fonts ?? []).join('\n')
  const adjustments = usePlayerPrefs(useShallow(assAdjustments))
  const delay = usePlayerState((s) => s.subtitleDelay)
  const [script, setScript] = useState<string | null>(null)
  const [renderer, setRenderer] = useState<JASSUB | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setScript)
      .catch(() => undefined)
    return () => ctrl.abort()
  }, [url])

  useEffect(() => {
    const video = engine.video
    const host = hostRef.current
    if (!video || !host || script === null) return
    // A canvas can hand off to an OffscreenCanvas only once, so each renderer gets its own.
    const canvas = document.createElement('canvas')
    canvas.style.position = 'absolute'
    canvas.style.pointerEvents = 'none'
    host.append(canvas)
    let disposed = false
    const instance = createAssRenderer({
      video,
      canvas,
      subContent: adjustAss(script, assAdjustments(usePlayerPrefs.getState())),
      fonts: fontKey ? fontKey.split('\n') : [],
      prescaleFactor: 0.8,
    })
    instance
      .then(async (r) => {
        if (disposed) return void r.destroy()
        await r.ready
        if (!disposed) setRenderer(r)
      })
      .catch(() => undefined)
    return () => {
      disposed = true
      setRenderer(null)
      instance
        .then((r) => void r.destroy())
        .catch(() => undefined)
        .finally(() => canvas.remove())
    }
  }, [engine, script, fontKey])

  useEffect(() => {
    const video = engine.video
    if (!renderer || !video || script === null) return
    let stale = false
    const apply = async () => {
      await loadAssFonts(renderer, adjustments.font)
      if (stale) return
      await renderer.renderer.setTrack(adjustAss(script, adjustments))
      await (video.paused ? drawPausedFrame(renderer, video) : renderer.resize(true))
    }
    // Re-reading a long script takes a moment; wait for the slider to settle.
    const timer = window.setTimeout(() => void apply().catch(() => undefined), 60)
    return () => {
      stale = true
      window.clearTimeout(timer)
    }
  }, [engine, renderer, script, adjustments])

  useEffect(() => {
    if (renderer) void setAssDelay(renderer, delay).catch(() => undefined)
  }, [renderer, delay])

  return <div ref={hostRef} {...stylex.props(styles.assHost)} />
}

const styles = stylex.create({
  vttLayer: {
    color: player.subtitleText,
    position: 'absolute',
    left: '5%',
    right: '5%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.25em',
    pointerEvents: 'none',
    textAlign: 'center',
    transitionProperty: 'bottom',
    transitionDuration: '300ms',
    transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  },
  cue: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  line: {
    display: 'inline-block',
    paddingInline: '0.3em',
    paddingBlock: '0.1em',
    fontWeight: 500,
    lineHeight: 1.35,
    borderRadius: '0.2em',
    textWrap: 'balance',
  },
  outline: {
    // Painted under the fill, so only the outer half of the stroke shows.
    WebkitTextStroke: '0.16em #000',
    paintOrder: 'stroke fill',
    textShadow: player.subtitleShadow,
  },
  box: {
    backgroundColor: player.subtitleBg,
  },
  assHost: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
  },
})
