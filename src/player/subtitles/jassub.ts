import type JASSUB from 'jassub'
import { ASS_FONT_URLS } from './fonts'

export interface AssRendererOptions {
  video: HTMLVideoElement
  canvas: HTMLCanvasElement
  subContent: string
  fonts?: string[]
  prescaleFactor?: number
}

/**
 * Lazy JASSUB (libass WASM) factory. The worker/wasm URLs are resolved by Vite so the
 * multi-megabyte renderer only downloads when an ASS track is actually selected.
 */
export async function createAssRenderer(opts: AssRendererOptions): Promise<JASSUB> {
  const [{ default: JASSUB }, workerUrl, wasmUrl, modernWasmUrl] = await Promise.all([
    import('jassub'),
    import('jassub/dist/worker/worker.js?worker&url').then((m) => m.default),
    import('jassub/dist/wasm/jassub-worker.wasm?url').then((m) => m.default),
    import('jassub/dist/wasm/jassub-worker-modern.wasm?url').then((m) => m.default),
  ])
  return new JASSUB({
    video: opts.video,
    canvas: opts.canvas,
    subContent: opts.subContent,
    fonts: opts.fonts ?? [],
    availableFonts: { ...ASS_FONT_URLS },
    prescaleFactor: opts.prescaleFactor,
    queryFonts: false,
    workerUrl,
    wasmUrl,
    modernWasmUrl,
  })
}

/** Shows the renderer's subtitles `seconds` late, redrawing the current frame. */
export function setAssDelay(renderer: JASSUB, seconds: number) {
  renderer.timeOffset = -seconds
  return renderer.resize(true)
}

/**
 * Loads the chosen family and the fallback for what it lacks. The renderer fetches fonts on first
 * use without redrawing afterwards, so a paused picture needs them beforehand.
 */
export async function loadAssFonts(renderer: JASSUB, family: string | null) {
  await renderer.renderer._findAvailableFont('liberation sans')
  if (family) await renderer.renderer._findAvailableFont(family.toLowerCase())
}

/** Draws at the current time; the renderer otherwise waits for the video's next frame. */
export function drawPausedFrame(renderer: JASSUB, video: HTMLVideoElement) {
  const { currentTime, videoWidth, videoHeight } = video
  return renderer.manualRender(
    {
      expectedDisplayTime: performance.now(),
      mediaTime: currentTime,
      width: videoWidth,
      height: videoHeight,
    },
    true,
  )
}
