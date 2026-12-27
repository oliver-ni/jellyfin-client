import type { BaseItemDto, ImageType } from '@/api/gen/types.gen'
import { getSession } from './session'

export interface ImageOptions {
  type?: ImageType
  width?: number
  tag?: string
}

export function imageUrl(itemId: string, opts: ImageOptions = {}): string {
  const { type = 'Primary', width, tag } = opts
  const params = new URLSearchParams({ quality: '90' })
  if (width) params.set('fillWidth', String(Math.round(width)))
  if (tag) params.set('tag', tag)
  return `${getSession()?.serverUrl ?? ''}/Items/${itemId}/Images/${type}?${params}`
}

export interface ResolvedImage {
  url: string
  blurhash?: string
}

/** Prefer the item's own image, then fall back to the parent's (episode → series, etc). */
export function itemImage(item: BaseItemDto, type: ImageType, width: number): ResolvedImage | null {
  const pick = (id?: string | null, tag?: string | null) =>
    id && tag
      ? {
          url: imageUrl(id, { type, tag, width }),
          blurhash: item.ImageBlurHashes?.[type]?.[tag] ?? undefined,
        }
      : null
  switch (type) {
    case 'Primary':
      return (
        pick(item.Id, item.ImageTags?.Primary) ?? pick(item.SeriesId, item.SeriesPrimaryImageTag)
      )
    case 'Thumb':
      return (
        pick(item.Id, item.ImageTags?.Thumb) ??
        pick(item.ParentThumbItemId, item.ParentThumbImageTag)
      )
    case 'Logo':
      return (
        pick(item.Id, item.ImageTags?.Logo) ?? pick(item.ParentLogoItemId, item.ParentLogoImageTag)
      )
    case 'Backdrop':
      return (
        pick(item.Id, item.BackdropImageTags?.[0]) ??
        pick(item.ParentBackdropItemId, item.ParentBackdropImageTags?.[0])
      )
    default:
      return pick(item.Id, item.ImageTags?.[type])
  }
}

/** Landscape art: episode still → Thumb → Backdrop, with parent fallbacks. */
export function landscapeImage(item: BaseItemDto, width: number): ResolvedImage | null {
  const still = item.Type === 'Episode' && item.ImageTags?.Primary
  return (
    (still ? itemImage(item, 'Primary', width) : null) ??
    itemImage(item, 'Thumb', width) ??
    itemImage(item, 'Backdrop', width)
  )
}

/** Backdrop for full-bleed heroes: own Backdrop → parent Backdrop → Thumb. */
export function backdropImage(item: BaseItemDto, width: number): ResolvedImage | null {
  return itemImage(item, 'Backdrop', width) ?? itemImage(item, 'Thumb', width)
}

/**
 * Twice what a 2x screen needs for the widest logo: Jellyfin's resize leaves jagged edges when it shrinks a
 * large logo to display size in one step, so the browser does the last halving.
 */
const LOGO_WIDTH = 1600

/** Title-treatment logo (Logo image), own or inherited from the series. */
export const logoImage = (item: BaseItemDto): string | null =>
  itemImage(item, 'Logo', LOGO_WIDTH)?.url ?? null
