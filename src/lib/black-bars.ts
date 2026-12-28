/** Black bars baked into a picture, as the share of its width (`x`) and height (`y`) each one takes. */
export interface Bars {
  x: number
  y: number
}

const SAMPLE_WIDTH = 200
const BLACK = 24
/** Thinner is a dark edge, thicker is a dark scene. */
const MIN_BAR = 0.04
const MAX_BAR = 0.3

/** Bars come in equal pairs; darkness on one side only is part of the picture. */
function pair(length: number, isBlack: (line: number) => boolean): number {
  const limit = Math.ceil(length * MAX_BAR) + 1
  const run = (line: (i: number) => number) => {
    let n = 0
    while (n < limit && isBlack(line(n))) n++
    return n
  }
  const start = run((i) => i)
  if (start < length * MIN_BAR || start === limit) return 0
  const end = run((i) => length - 1 - i)
  if (end === limit || Math.abs(start - end) > Math.max(2, length * 0.01)) return 0
  // One line further in, past the blurred edge.
  return (Math.max(start, end) + 1) / length
}

/** `pixels` is RGBA, row by row. */
export function findBars(pixels: ArrayLike<number>, width: number, height: number): Bars | null {
  const black = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return pixels[i]! <= BLACK && pixels[i + 1]! <= BLACK && pixels[i + 2]! <= BLACK
  }
  const x = pair(width, (column) => {
    for (let y = 0; y < height; y++) if (!black(column, y)) return false
    return true
  })
  const y = pair(height, (row) => {
    for (let x = 0; x < width; x++) if (!black(x, row)) return false
    return true
  })
  return x || y ? { x, y } : null
}

let canvas: CanvasRenderingContext2D | null = null

/** The image must have been requested with CORS, or its pixels can't be read. */
export function imageBars(img: HTMLImageElement): Bars | null {
  canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!canvas) return null
  const width = Math.min(SAMPLE_WIDTH, img.naturalWidth)
  const height = Math.round((width * img.naturalHeight) / img.naturalWidth)
  if (!height) return null
  canvas.canvas.width = width
  canvas.canvas.height = height
  canvas.drawImage(img, 0, 0, width, height)
  return findBars(canvas.getImageData(0, 0, width, height).data, width, height)
}
