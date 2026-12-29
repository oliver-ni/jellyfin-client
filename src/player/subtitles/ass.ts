import type { SubtitleEdge } from '../store'

export interface AssAdjustments {
  /** Multiplies the size of dialogue; 1 leaves it as authored. */
  scale: number
  /** Moves bottom-aligned dialogue up, as a fraction of the picture's height. */
  lift: number
  /** Font family; null, here and below, leaves the script's own. */
  font: string | null
  /** `#rrggbb` */
  color: string | null
  edge: SubtitleEdge | null
}

/** Overrides that tie a line to the picture (translated signs, karaoke, drawings). */
const PLACED_RE = /\\(?:pos|move|org|i?clip)\s*\(|\\p\s*[1-9]|\\[kK][fot]?\s*\d/
/** Styles named for something other than dialogue, whose lines aren't always placed. */
const SIGN_STYLE_RE = /sign|(?<!sub)title|song|karaoke|lyric|romaji|insert|opening|ending/i
/** `OP`, `ED2_English`, `show_op1`; not `Ed`, who may be speaking. */
const THEME_STYLE_RE = /(?<![A-Za-z])(?:OP|ED|op|ed)(?![A-Za-z])/
const DIALOGUE_STYLE_RE = /^(?:default|main|dialog)/i
const INLINE_ALIGN_RE = /\\an?\s*(\d+)/
/** A signed `\fs` is relative to the size before it, so it scales by itself. */
const INLINE_SIZE_RE = /\\(fs(?!-)|fsp|[xy]?bord|[xy]?shad)(-?\d*\.?\d+)/g
const INLINE_RESET_RE = /\\r([^\\}]+)/g
const INLINE_FONT_RE = /\\fn[^\\}]*/g
const INLINE_COLOR_RE = /\\1?c\s*(?:&[^\\})]*)?(?=[\\})])/g
/** Blur softens the authored edge; on a box it would blur the letters instead. */
const INLINE_EDGE_RE = /\\(?:[xy]?bord|[xy]?shad|[34]c|[34]a|blur|be)[^\\})]*/g
const SCALED_FIELDS = ['fontsize', 'spacing', 'outline', 'shadow']
/** libass's script height when the file doesn't give one. */
const DEFAULT_HEIGHT = 288
const SUFFIX = ' (adjusted)'
/** Signs often have a style each, so one with less than this share of the lines may be a sign's. */
const DIALOGUE_SHARE = 0.05
/** Songs are set in a font of their own; one with more of the lines than this is a second dialogue font. */
const SONG_FONT_SHARE = 0.3

/**
 * Resizes and raises the dialogue of an ASS/SSA script. Dialogue moves to adjusted copies of its
 * styles, so placed lines sharing a style keep the look they were authored with.
 */
export function adjustAss(script: string, adjustments: AssAdjustments): string {
  const { scale, lift, font, color, edge } = adjustments
  if (scale === 1 && lift === 0 && !font && !color && !edge) return script

  const height = Number(/^PlayResY:\s*(\d+)/im.exec(script)?.[1]) || DEFAULT_HEIGHT
  const raise = Math.round(height * lift)
  const replaced: Record<string, string> = {
    ...(font && { fontname: font }),
    ...(color && { primarycolour: assColor(color) }),
    ...(edge === 'outline' && {
      borderstyle: '1',
      outlinecolour: '&H00000000',
      backcolour: '&H00000000',
      outline: multiply(height * 0.005, scale),
      shadow: '0',
    }),
    // SSA scripts take the outline colour from BackColour. Border style 3 fills a box with the outline colour, padded by the outline's width.
    ...(edge === 'box' && {
      borderstyle: '3',
      outlinecolour: '&H40000000',
      backcolour: '&H40000000',
      outline: multiply(height * 0.008, scale),
      shadow: '0',
    }),
  }
  const styles = new Map<string, { bottom: boolean; margin: number }>()
  const lines = parseLines(script)
  const signs = signStyles(lines)

  const adjustStyle = ({ line, format }: ScriptLine) => {
    const fields = splitFields(line, format.length)
    const name = styleName(fields[format.indexOf('name')])
    if (!name || signs.has(name)) return line
    // 1–3 is the bottom row in both the ASS and the older SSA numbering.
    const alignment = Number(fields[format.indexOf('alignment')] ?? 2)
    const bottom = alignment >= 1 && alignment <= 3
    styles.set(name, { bottom, margin: Number(fields[format.indexOf('marginv')] ?? 0) })
    const copy = fields.map((value, i) => {
      if (format[i] === 'name') return name + SUFFIX
      if (format[i] in replaced) return replaced[format[i]]
      if (edge && format[i] === 'primarycolour') return legible(value)
      if (SCALED_FIELDS.includes(format[i])) return multiply(value, scale)
      if (format[i] === 'marginv' && bottom) return String(Number(value) + raise)
      return value
    })
    return `${line}\nStyle: ${copy.join(',')}`
  }

  const adjustDialogue = ({ line, format }: ScriptLine) => {
    const fields = splitFields(line, format.length)
    const textAt = format.indexOf('text')
    const styleAt = format.indexOf('style')
    const marginAt = format.indexOf('marginv')
    const text = fields[textAt]
    if (text === undefined || styleAt === -1 || PLACED_RE.test(text)) return line
    const authored = styleName(fields[styleAt])
    if (signs.has(authored) || isSignName(authored)) return line
    const name = styles.has(authored) ? authored : 'Default'
    const style = styles.get(name)
    if (!style) return line

    fields[styleAt] = name + SUFFIX
    const align = Number(INLINE_ALIGN_RE.exec(text)?.[1] ?? (style.bottom ? 2 : 8))
    const margin = Number(fields[marginAt])
    if (align <= 3) {
      // The line's own margin replaces its style's, so it is raised as well.
      if (margin > 0 || !style.bottom) fields[marginAt] = String((margin || style.margin) + raise)
    } else if (style.bottom && margin === 0) {
      // Moved off the bottom by an override: keep it clear of the style's raised margin.
      fields[marginAt] = String(style.margin || 1)
    }
    fields[textAt] = text.replace(/\{[^}]*\}/g, (block) => {
      let tags = block
      if (font) tags = tags.replace(INLINE_FONT_RE, '')
      if (color) tags = tags.replace(INLINE_COLOR_RE, '')
      if (edge) {
        tags = tags
          .replace(INLINE_EDGE_RE, '')
          .replace(INLINE_COLOR_RE, (tag) => tag.replace(/&H[\da-f]+/i, legible))
      }
      return tags
        .replace(INLINE_SIZE_RE, (_, tag, value) => `\\${tag}${multiply(value, scale)}`)
        .replace(INLINE_RESET_RE, (tag, to) => (styles.has(to.trim()) ? tag + SUFFIX : tag))
    })
    return `Dialogue: ${fields.join(',')}`
  }

  return lines
    .map((l) => {
      if (l.kind === 'style') return adjustStyle(l)
      if (l.kind === 'dialogue') return adjustDialogue(l)
      return l.line
    })
    .join('\n')
}

interface ScriptLine {
  line: string
  kind: 'style' | 'dialogue' | null
  /** Lowercase field names, in order. */
  format: string[]
}

function parseLines(script: string): ScriptLine[] {
  let section = ''
  let format: string[] = []
  return script.split(/\r\n?|\n/).map((line) => {
    let kind: ScriptLine['kind'] = null
    const header = /^\s*\[(.+)\]\s*$/.exec(line)
    if (header) {
      section = header[1].toLowerCase()
      format = []
    } else if (/^Format:/i.test(line)) {
      format = splitFields(line).map((f) => f.trim().toLowerCase())
    } else if (/^Style:/i.test(line) && section.includes('styles')) {
      kind = 'style'
    } else if (/^Dialogue:/i.test(line) && section === 'events') {
      kind = 'dialogue'
    }
    return { line, kind, format }
  })
}

function isSignName(style: string): boolean {
  return SIGN_STYLE_RE.test(style) || THEME_STYLE_RE.test(style)
}

/**
 * Styles that aren't dialogue's: named as such, or unlike the most used one and either rare or in
 * a font of their own.
 */
function signStyles(lines: ScriptLine[]): Set<string> {
  const looks = new Map<string, string>()
  const fonts = new Map<string, string>()
  const signs = new Set<string>()
  for (const { line, kind, format } of lines) {
    if (kind !== 'style') continue
    const fields = splitFields(line, format.length)
    const name = styleName(fields[format.indexOf('name')])
    if (isSignName(name)) signs.add(name)
    fonts.set(name, fields[format.indexOf('fontname')]?.trim().toLowerCase() ?? '')
    looks.set(
      name,
      ['fontname', 'fontsize', 'bold'].map((f) => fields[format.indexOf(f)]?.trim()).join(),
    )
  }

  const uses = new Map<string, number>()
  const fontUses = new Map<string, number>()
  let total = 0
  for (const { line, kind, format } of lines) {
    if (kind !== 'dialogue') continue
    const fields = splitFields(line, format.length)
    const authored = styleName(fields[format.indexOf('style')])
    if (signs.has(authored) || PLACED_RE.test(fields[format.indexOf('text')] ?? '')) continue
    const name = looks.has(authored) ? authored : 'Default'
    uses.set(name, (uses.get(name) ?? 0) + 1)
    const font = fonts.get(name) ?? ''
    fontUses.set(font, (fontUses.get(font) ?? 0) + 1)
    total += 1
  }

  const [main] = [...uses].sort((a, b) => b[1] - a[1])[0] ?? []
  if (!main) return signs
  for (const [name, count] of uses) {
    if (DIALOGUE_STYLE_RE.test(name) || looks.get(name) === looks.get(main)) continue
    const font = fonts.get(name) ?? ''
    const songFont = font !== fonts.get(main) && (fontUses.get(font) ?? 0) < total * SONG_FONT_SHARE
    if (songFont || count < total * DIALOGUE_SHARE) signs.add(name)
  }
  return signs
}

function styleName(field: string | undefined): string {
  return field?.trim().replace(/^\*+/, '') ?? ''
}

/** The comma-separated values after `Key:`; the last of `count` keeps any commas of its own. */
function splitFields(line: string, count = Infinity): string[] {
  const parts = line
    .slice(line.indexOf(':') + 1)
    .trimStart()
    .split(',')
  if (parts.length <= count) return parts
  return [...parts.slice(0, count - 1), parts.slice(count - 1).join(',')]
}

/** `#rrggbb` as ASS's `&HAABBGGRR`. */
function assColor(hex: string): string {
  const [, r, g, b] = /^#(..)(..)(..)$/.exec(hex) ?? []
  return `&H00${b}${g}${r}`.toUpperCase()
}

/**
 * An ASS color, or white with its transparency when it is too dark to read on our black edges
 * (WCAG contrast under 4.5).
 */
function legible(color: string): string {
  const hex = /&H([\da-f]+)/i.exec(color)?.[1]
  const abgr = hex ? parseInt(hex, 16) : parseInt(color, 10)
  if (Number.isNaN(abgr)) return color
  const [r, g, b] = [abgr, abgr >> 8, abgr >> 16].map((c) => ((c & 255) / 255) ** 2.2)
  if (0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.175) return color
  const alpha = (abgr >>> 24).toString(16).padStart(2, '0')
  return `&H${alpha}FFFFFF`.toUpperCase()
}

function multiply(value: string | number, by: number): string {
  return String(Math.round(Number(value) * by * 100) / 100)
}
