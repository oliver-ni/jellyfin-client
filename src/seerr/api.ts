import { REQUEST_GROUPS, type RequestGroup } from '@/lib/request-groups'

/**
 * Seerr (formerly Jellyseerr), reached through the same-origin `/seerr` proxy (vite in
 * development, nginx in the container) so its cookie session works without CORS. Responses
 * are parsed into the client's own `Title` shape at this boundary; nothing else in the app
 * sees Seerr's types.
 */

const BASE = '/seerr/api/v1'
const TMDB_IMAGE = 'https://image.tmdb.org/t/p'

export type MediaType = 'movie' | 'tv'

/** Seerr's `MediaStatus` enum. */
export type Availability =
  | 'unknown'
  | 'pending'
  | 'processing'
  | 'partial'
  | 'available'
  | 'blocklisted'
  | 'deleted'

const AVAILABILITY: Record<number, Availability> = {
  1: 'unknown',
  2: 'pending',
  3: 'processing',
  4: 'partial',
  5: 'available',
  6: 'blocklisted',
  7: 'deleted',
}

/** Something can be requested when it is missing, or (for tv) only partly there. */
export const requestable = (a: Availability) =>
  a === 'unknown' || a === 'deleted' || a === 'partial'

/** Seerr has been asked for this and hasn't delivered all of it yet. */
export const incoming = (a: Availability) =>
  a === 'pending' || a === 'processing' || a === 'partial'

export interface Title {
  type: MediaType
  tmdbId: number
  name: string
  year: number | null
  overview: string
  tagline: string | null
  genres: string[]
  rating: number | null
  poster: string | null
  backdrop: string | null
  availability: Availability
  /** Jellyfin id when Seerr has matched it to the library. */
  jellyfinId: string | null
}

/** Where a download sits in Radarr/Sonarr's queue, in order of how alive it is. */
export const DOWNLOAD_STATES = ['downloading', 'importing', 'queued', 'paused', 'stalled'] as const
export type DownloadState = (typeof DOWNLOAD_STATES)[number]

/** One download the connected Radarr/Sonarr is working on. */
export interface Download {
  /** Release name as the downloader shows it. */
  title: string
  state: DownloadState
  size: number
  sizeLeft: number
  /** Downloader's estimate as `HH:MM:SS` (or `D.HH:MM:SS`); gone once it stops guessing. */
  timeLeft: string | null
  /** Episodes the release covers, as Sonarr matched them; empty for a film. */
  episodes: { season: number; number: number }[]
}

export interface Season {
  number: number
  name: string
  episodeCount: number
  availability: Availability
  downloads: Download[]
}

/** An episode as TMDB lists it, for seasons the library doesn't have. */
export interface Episode {
  number: number
  name: string
  overview: string
  airDate: string | null
  still: string | null
}

export interface TvDetails extends Title {
  type: 'tv'
  seasons: Season[]
  /** Sonarr's id for the show once Seerr has sent it there. */
  sonarrId: number | null
}

/** Seasons nobody has asked for yet. */
export const openSeasons = (t: TvDetails) => t.seasons.filter((s) => requestable(s.availability))

export interface MovieDetails extends Title {
  type: 'movie'
  runtimeMinutes: number | null
  downloads: Download[]
}

export interface SeerrUser {
  id: number
  /** Seerr's `Permission` bitmask. */
  permissions: number
}

const ADMIN = 2
const MANAGE_REQUESTS = 16
const REQUEST_VIEW = 16384

/** Whether Seerr will let this user list other people's requests. */
export const canViewAllRequests = (u: SeerrUser) =>
  (u.permissions & (ADMIN | MANAGE_REQUESTS | REQUEST_VIEW)) !== 0

/** Seerr's `MediaRequestStatus` enum. */
type RequestStatus = 'pending' | 'approved' | 'declined' | 'failed' | 'completed'

const REQUEST_STATUS: Record<number, RequestStatus> = {
  1: 'pending',
  2: 'approved',
  3: 'declined',
  4: 'failed',
  5: 'completed',
}

export interface Request {
  id: number
  type: MediaType
  tmdbId: number
  status: RequestStatus
  /** Where the title stands in the library, by Seerr's last scan. */
  availability: Availability
  seasons: number[]
  requestedBy: string
  jellyfinId: string | null
  /** Sonarr's id for a show Seerr has sent there; `null` for a film. */
  sonarrId: number | null
  /** Radarr's id for a film Seerr has sent there; `null` for a show. */
  radarrId: number | null
  downloads: Download[]
}

export const titleKey = (t: { type: MediaType; tmdbId: number }) => `${t.type}/${t.tmdbId}`

/**
 * One request per title. Seerr keeps a failed request beside its retry, and later seasons come
 * as requests of their own; the liveliest one speaks for the title, with everyone's seasons and
 * downloads.
 */
export function byTitle(requests: Request[]): Request[] {
  const groups = new Map<string, Request[]>()
  for (const r of requests) groups.set(titleKey(r), [...(groups.get(titleKey(r)) ?? []), r])
  const rank = (r: Request) => REQUEST_GROUPS.indexOf(requestGroup(r))
  return [...groups.values()].map((rs) => ({
    ...rs.reduce((a, b) => (rank(b) < rank(a) ? b : a)),
    seasons: [...new Set(rs.flatMap((r) => r.seasons))].sort((a, b) => a - b),
    requestedBy: [...new Set(rs.map((r) => r.requestedBy))].join(', '),
    downloads: [...new Map(rs.flatMap((r) => r.downloads).map((d) => [d.title, d])).values()],
  }))
}

/**
 * How much of a show request the library holds: episodes of the requested seasons that Jellyfin
 * has (`owned`, per season number) against how many TMDB lists for them.
 */
export interface Coverage {
  owned: number
  total: number
}

export function coverage(
  seasons: number[],
  title: TvDetails,
  owned: ReadonlyMap<number, number> = new Map(),
): Coverage {
  const wanted = title.seasons.filter((s) => seasons.includes(s.number))
  return {
    owned: wanted.reduce((n, s) => n + Math.min(owned.get(s.number) ?? 0, s.episodeCount), 0),
    total: wanted.reduce((n, s) => n + s.episodeCount, 0),
  }
}

const covered = (c: Coverage) => c.total > 0 && c.owned >= c.total

/**
 * Which group a request falls in. Approved with nothing in the downloader's queue is `missing`; a
 * show whose requested episodes are all there (`c` from `coverage`) is `done` whatever Seerr's
 * scan last said.
 */
export function requestGroup(r: Request, c: Coverage | null = null): RequestGroup {
  switch (r.status) {
    case 'pending':
      return 'pending'
    case 'declined':
    case 'failed':
      return 'closed'
  }
  if (r.availability === 'available' || (c && covered(c))) return 'done'
  if (r.downloads.length > 0) return 'downloading'
  return 'missing'
}

export class SeerrError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface RawDownload {
  downloadId?: string
  title: string
  status: string
  size: number
  sizeLeft: number
  timeLeft?: string
  episode?: { seasonNumber: number; episodeNumber: number }
}

interface RawRequest {
  id: number
  status: number
  type: string
  media: {
    tmdbId: number
    status: number
    jellyfinMediaId: string | null
    externalServiceId?: number | null
    downloadStatus?: RawDownload[]
  }
  seasons: { seasonNumber: number }[]
  requestedBy: { displayName: string }
}

interface RawMediaInfo {
  status?: number
  jellyfinMediaId?: string | null
  externalServiceId?: number | null
  seasons?: { seasonNumber: number; status: number }[]
  requests?: { status: number; seasons?: { seasonNumber: number }[] }[]
  downloadStatus?: RawDownload[]
}

interface RawEpisode {
  episodeNumber: number
  name: string
  overview?: string
  airDate?: string | null
  stillPath?: string | null
}

interface RawTitle {
  id: number
  mediaType: string
  title?: string
  name?: string
  releaseDate?: string
  firstAirDate?: string
  overview?: string
  tagline?: string
  genres?: { name: string }[]
  voteAverage?: number
  posterPath?: string | null
  backdropPath?: string | null
  runtime?: number | null
  seasons?: { seasonNumber: number; name: string; episodeCount: number }[]
  mediaInfo?: RawMediaInfo
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...init?.headers },
  })
  // Without the proxy the SPA fallback answers with index.html.
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new SeerrError(res.status, 'Seerr is not configured')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null
    throw new SeerrError(res.status, body?.message ?? `Seerr responded with ${res.status}`)
  }
  return res.json() as Promise<T>
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const year = (date?: string) => (date ? Number(date.slice(0, 4)) || null : null)
const image = (path: string | null | undefined, size: string) =>
  path ? `${TMDB_IMAGE}/${size}${path}` : null
// Stills come back as full `…/t/p/original//path` URLs where posters are bare paths.
const still = (url: string | null | undefined) =>
  image(url?.replace(/^.*\/t\/p\/\w+\/+/, '/'), 'w500')

const DOWNLOAD_STATE: Record<string, DownloadState> = {
  downloading: 'downloading',
  completed: 'importing',
  queued: 'queued',
  delay: 'queued',
  paused: 'paused',
  warning: 'stalled',
  failed: 'stalled',
  downloadClientUnavailable: 'stalled',
}

/** Sonarr lists a season pack once per episode; one entry per actual download. */
function toDownloads(raw: RawDownload[]): Download[] {
  const out = new Map<string | RawDownload, Download>()
  for (const d of raw) {
    const key = d.downloadId ?? d
    const download = out.get(key) ?? {
      title: d.title,
      state: DOWNLOAD_STATE[d.status] ?? 'queued',
      size: d.size,
      sizeLeft: d.sizeLeft,
      timeLeft: d.timeLeft ?? null,
      episodes: [],
    }
    if (d.episode) {
      download.episodes.push({ season: d.episode.seasonNumber, number: d.episode.episodeNumber })
    }
    out.set(key, download)
  }
  return [...out.values()]
}

function toTitle(raw: RawTitle): Title {
  return {
    type: raw.mediaType === 'tv' ? 'tv' : 'movie',
    tmdbId: raw.id,
    name: raw.title ?? raw.name ?? '',
    year: year(raw.releaseDate ?? raw.firstAirDate),
    overview: raw.overview ?? '',
    tagline: raw.tagline || null,
    genres: raw.genres?.map((g) => g.name) ?? [],
    rating: raw.voteAverage || null,
    poster: image(raw.posterPath, 'w342'),
    backdrop: image(raw.backdropPath, 'w1280'),
    availability: AVAILABILITY[raw.mediaInfo?.status ?? 1] ?? 'unknown',
    jellyfinId: raw.mediaInfo?.jellyfinMediaId ?? null,
  }
}

/**
 * `false` when nothing proxies `/seerr`, so the SPA fallback (or Vite's 404) answers instead.
 * Rejects when the answer is unknown: the network dropped or Seerr is down.
 */
export async function isConfigured(): Promise<boolean> {
  const res = await fetch(`${BASE}/status`, { headers: { Accept: 'application/json' } })
  if (res.status === 404) return false
  if (!res.ok) throw new SeerrError(res.status, `Seerr responded with ${res.status}`)
  return res.headers.get('content-type')?.includes('application/json') ?? false
}

/** The signed-in Seerr user, or `null` when the cookie session is missing or expired. */
export async function me(): Promise<SeerrUser | null> {
  return request<SeerrUser>('/auth/me').catch((err: unknown) => {
    if (err instanceof SeerrError && (err.status === 401 || err.status === 403)) return null
    throw err
  })
}

/** Opens a Jellyfin Quick Connect request through Seerr's own connection to the server. */
export function quickConnectInitiate(): Promise<{ code: string; secret: string }> {
  return request('/auth/jellyfin/quickconnect/initiate', { method: 'POST' })
}

/** Signs in as the Jellyfin user who authorised the request behind `secret`. */
export function quickConnectAuthenticate(secret: string): Promise<SeerrUser> {
  return request<SeerrUser>('/auth/jellyfin/quickconnect/authenticate', json({ secret }))
}

export function signOut() {
  return request('/auth/logout', { method: 'POST' })
}

export async function search(query: string): Promise<Title[]> {
  // Seerr rejects the reserved characters `encodeURIComponent` leaves alone ("K-On!").
  const encoded = encodeURIComponent(query).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  const page = await request<{ results: RawTitle[] }>(`/search?query=${encoded}&page=1`)
  return page.results.filter((r) => r.mediaType === 'movie' || r.mediaType === 'tv').map(toTitle)
}

export async function movie(tmdbId: number): Promise<MovieDetails> {
  const raw = await request<RawTitle>(`/movie/${tmdbId}`)
  return {
    ...toTitle(raw),
    type: 'movie',
    runtimeMinutes: raw.runtime || null,
    downloads: toDownloads(raw.mediaInfo?.downloadStatus ?? []),
  }
}

/**
 * Per-season availability. Seerr only lists a season under `mediaInfo.seasons` once the
 * downloader reports on it; until then an open request is the only sign it is spoken for.
 */
function seasonAvailability(info: RawMediaInfo | undefined): Map<number, Availability> {
  const out = new Map<number, Availability>()
  for (const req of info?.requests ?? []) {
    const status = REQUEST_STATUS[req.status]
    if (status === 'declined' || status === 'failed') continue
    for (const s of req.seasons ?? []) {
      out.set(s.seasonNumber, status === 'pending' ? 'pending' : 'processing')
    }
  }
  for (const s of info?.seasons ?? []) {
    const a = AVAILABILITY[s.status]
    if (a && a !== 'unknown') out.set(s.seasonNumber, a)
  }
  return out
}

export async function tv(tmdbId: number): Promise<TvDetails> {
  const raw = await request<RawTitle>(`/tv/${tmdbId}`)
  const availability = seasonAvailability(raw.mediaInfo)
  const downloads = raw.mediaInfo?.downloadStatus ?? []
  return {
    ...toTitle(raw),
    type: 'tv',
    sonarrId: raw.mediaInfo?.externalServiceId ?? null,
    seasons: (raw.seasons ?? [])
      .filter((s) => s.seasonNumber > 0)
      .map((s) => ({
        number: s.seasonNumber,
        name: s.name,
        episodeCount: s.episodeCount,
        availability: availability.get(s.seasonNumber) ?? 'unknown',
        downloads: toDownloads(downloads.filter((d) => d.episode?.seasonNumber === s.seasonNumber)),
      })),
  }
}

export async function episodes(tmdbId: number, season: number): Promise<Episode[]> {
  const raw = await request<{ episodes: RawEpisode[] }>(`/tv/${tmdbId}/season/${season}`)
  return raw.episodes.map((e) => ({
    number: e.episodeNumber,
    name: e.name,
    overview: e.overview ?? '',
    airDate: e.airDate ?? null,
    still: still(e.stillPath),
  }))
}

/** Seerr's `/request` orderings: by when a request was made, or by when it last changed. */
export type RequestSort = 'added' | 'modified'

/** Newest first by `sort`; one user's, or everyone's when `userId` is omitted. */
export async function requests(
  userId?: number,
  sort: RequestSort = 'modified',
): Promise<Request[]> {
  const page = await request<{ results: RawRequest[] }>(
    `/request?take=100&sort=${sort}${userId === undefined ? '' : `&requestedBy=${userId}`}`,
  )
  return page.results.map((r) => {
    const seasons = r.seasons.map((s) => s.seasonNumber).sort((a, b) => a - b)
    const type = r.type === 'tv' ? 'tv' : 'movie'
    return {
      id: r.id,
      type,
      tmdbId: r.media.tmdbId,
      status: REQUEST_STATUS[r.status] ?? 'pending',
      availability: AVAILABILITY[r.media.status] ?? 'unknown',
      seasons,
      requestedBy: r.requestedBy.displayName,
      jellyfinId: r.media.jellyfinMediaId,
      sonarrId: type === 'tv' ? (r.media.externalServiceId ?? null) : null,
      radarrId: type === 'movie' ? (r.media.externalServiceId ?? null) : null,
      downloads: toDownloads(
        (r.media.downloadStatus ?? []).filter(
          (d) => !d.episode || seasons.includes(d.episode.seasonNumber),
        ),
      ),
    }
  })
}

export function requestMovie(tmdbId: number) {
  return request('/request', json({ mediaType: 'movie', mediaId: tmdbId }))
}

export function requestSeasons(tmdbId: number, seasons: number[]) {
  return request('/request', json({ mediaType: 'tv', mediaId: tmdbId, seasons }))
}
