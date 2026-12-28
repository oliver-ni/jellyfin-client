import { expect, test } from 'vitest'
import { findBars } from './black-bars'

const W = 160
const H = 90

function picture(lit: (x: number, y: number) => boolean) {
  const pixels = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      pixels.fill(lit(x, y) ? 120 : 8, (y * W + x) * 4, (y * W + x) * 4 + 3)
  return findBars(pixels, W, H)
}

test('finds bars on the sides', () => {
  expect(picture((x) => x >= 20 && x < 140)).toEqual({ x: 21 / W, y: 0 })
})

test('finds bars above and below', () => {
  expect(picture((_, y) => y >= 11 && y < 79)).toEqual({ x: 0, y: 12 / H })
})

test('finds bars all around', () => {
  expect(picture((x, y) => x >= 20 && x < 140 && y >= 11 && y < 79)).toEqual({
    x: 21 / W,
    y: 12 / H,
  })
})

test('leaves pictures without bars alone', () => {
  expect(picture(() => true)).toBeNull()
  expect(picture(() => false)).toBeNull()
  expect(picture((x) => x >= 20)).toBeNull()
  expect(picture((x) => x >= 20 && x < 120)).toBeNull()
  expect(picture((x) => x >= 70 && x < 90)).toBeNull()
})
