import '@fontsource/noto-sans-mono/400.css'
import '@fontsource/noto-serif/400.css'
import monoUrl from '@fontsource/noto-sans-mono/files/noto-sans-mono-latin-400-normal.woff2?url'
import serifUrl from '@fontsource/noto-serif/files/noto-serif-latin-400-normal.woff2?url'
import sansUrl from 'jassub/dist/default.woff2?url'
import type { SubtitleFont } from '../store'

/** Font stacks for plain-text subtitles. */
export const CSS_FONTS: Record<SubtitleFont, string> = {
  sans: 'inherit',
  serif: '"Noto Serif", serif',
  mono: '"Noto Sans Mono", monospace',
}

/** Families for ASS tracks, which can only use fonts handed to the renderer. */
export const ASS_FONTS: Record<SubtitleFont, string> = {
  sans: 'Liberation Sans',
  serif: 'Noto Serif',
  mono: 'Noto Sans Mono',
}

/** Loaded by the renderer when a script asks for the family. */
export const ASS_FONT_URLS: Record<string, string> = {
  'liberation sans': sansUrl,
  'noto serif': serifUrl,
  'noto sans mono': monoUrl,
}
