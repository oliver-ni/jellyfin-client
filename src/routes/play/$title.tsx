import * as stylex from '@stylexjs/stylex'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, notFound, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { titleHead } from '@/brand'
import { useEpisodeCode } from '@/hooks/useEpisodeCode'
import { idFromHandle } from '@/lib/handle'
import { itemLink, playLink } from '@/lib/item-link'
import { invalidateUserData, queries } from '@/lib/queries'
import {
  audioIndexOf,
  AUTO_QUALITY,
  playbackQueries,
  QUALITY_OPTIONS,
  reportProgress,
  reportStart,
  reportStopped,
  seriesStartEpisode,
  ticksToSeconds,
  toNextItem,
  toSegments,
  trickplayThumbnailer,
  type PlaybackSelection,
  type PlaybackSession,
} from '@/lib/playback'
import { getSession, requireSession, useRequiredSession } from '@/lib/session'
import { rememberedTracks, rememberTracks } from '@/lib/track-choice'
import { Player, type PlaybackSnapshot, type PlayerTracks, type ProgressReason } from '@/player'
import { fonts } from '@/theme/tokens.stylex'

export const Route = createFileRoute('/play/$title')({
  beforeLoad: requireSession,
  // A series has no stream of its own; play its next-up episode instead.
  loader: async ({ context: { queryClient }, params }) => {
    const id = idFromHandle(params.title)
    if (!id) throw notFound()
    const session = getSession()
    if (!session) return { id, name: null }
    const item = await queryClient
      .ensureQueryData(queries.item(session.userId, id))
      .catch(() => null)
    if (item?.Type !== 'Series') return { id, name: item?.SeriesName ?? item?.Name ?? null }
    const episode = await seriesStartEpisode(session.userId, id).catch(() => null)
    if (episode) throw redirect({ ...playLink(episode), replace: true })
    return { id, name: item.Name ?? null }
  },
  head: ({ loaderData }) => titleHead(loaderData?.name),
  component: PlayPage,
})

function PlayPage() {
  const { id } = Route.useLoaderData()
  const { userId } = useRequiredSession()
  // The resume position must come from the server now, not from a cached card.
  const item = useQuery({ ...queries.item(userId, id), staleTime: 0 })
  const back = useBack(item.data)

  if (item.isError) {
    return <Fallback message="This title could not be loaded." onBack={back} />
  }
  if (!item.data || !item.isFetchedAfterMount) return <Fallback />
  return <ItemPlayer key={id} item={item.data} userId={userId} onBack={back} />
}

/** Leaves the player: back in history, or to the title's page when this tab opened on it. */
function useBack(item: BaseItemDto | undefined) {
  const router = useRouter()
  const navigate = useNavigate()
  return useCallback(() => {
    if (router.history.canGoBack()) router.history.back()
    else void navigate({ ...(item ? itemLink(item) : { to: '/watch' }), replace: true })
  }, [router, navigate, item])
}

/** The player's id for a server stream index; no stream (`null`, or `-1` for subtitles off) has none. */
const trackId = (index: number | null) => (index === null || index < 0 ? null : String(index))

interface ItemPlayerProps {
  item: BaseItemDto
  userId: string
  onBack: () => void
}

function ItemPlayer({ item, userId, onBack }: ItemPlayerProps) {
  const itemId = item.Id ?? ''
  const navigate = useNavigate()
  const segments = useQuery(playbackQueries.segments(itemId))
  const nextEpisode = useQuery({
    ...playbackQueries.nextEpisode(userId, item),
    enabled: Boolean(item.SeriesId),
  })

  const [selection, setSelection] = useState<PlaybackSelection>(() => ({
    ...rememberedTracks(item),
    qualityId: AUTO_QUALITY,
    reencode: false,
  }))
  // Where the next session starts from.
  const [startTime, setStartTime] = useState(() =>
    ticksToSeconds(item.UserData?.PlaybackPositionTicks),
  )
  // The previous session keeps playing until the new one is ready.
  const negotiation = useQuery({
    ...playbackQueries.session(item, userId, selection, startTime),
    placeholderData: keepPreviousData,
  })
  const session = negotiation.data ?? null
  // A track the server won't play must not make the episode unplayable: back to its own picks,
  // the audio first.
  const rejected =
    negotiation.isError && (selection.audioIndex !== null || selection.subtitleIndex !== -1)
  if (rejected) {
    setSelection({
      ...selection,
      ...(selection.audioIndex === null ? { subtitleIndex: -1 } : { audioIndex: null }),
    })
  }
  const error = rejected ? null : (negotiation.error?.message ?? null)

  const tracks = useMemo<PlayerTracks | null>(
    () =>
      session && {
        audioTracks: session.audioTracks,
        audioTrackId: trackId(audioIndexOf(session, selection)),
        subtitleTracks: session.subtitleTracks,
        subtitleTrackId: trackId(selection.subtitleIndex),
        qualityOptions: QUALITY_OPTIONS,
        qualityId: selection.qualityId,
      },
    [session, selection],
  )

  const onProgress = usePlaybackReporting(session, selection, itemId)

  const select = useCallback((patch: Partial<PlaybackSelection>, snap: PlaybackSnapshot) => {
    setStartTime(snap.time)
    setSelection((prev) => ({ ...prev, ...patch }))
  }, [])

  const onAudioChange = useCallback(
    (id: string, snap: PlaybackSnapshot) => {
      const track = session?.audioTracks.find((t) => t.id === id)
      if (item.SeriesId && track) rememberTracks(item.SeriesId, { audio: track })
      select({ audioIndex: Number(id) }, snap)
    },
    [select, session, item.SeriesId],
  )
  const onQualityChange = useCallback(
    (id: string, snap: PlaybackSnapshot) => select({ qualityId: id }, snap),
    [select],
  )
  const onSubtitleChange = useCallback(
    (id: string | null, snap: PlaybackSnapshot) => {
      const track = session?.subtitleTracks.find((t) => t.id === id) ?? null
      if (item.SeriesId) rememberTracks(item.SeriesId, { subtitle: track })
      select({ subtitleIndex: id !== null ? Number(id) : -1 }, snap)
    },
    [select, session, item.SeriesId],
  )

  const onDecodeError = useCallback(
    (snap: PlaybackSnapshot) => {
      if (selection.reencode) return false
      select({ reencode: true }, snap)
      return true
    },
    [select, selection.reencode],
  )

  const code = useEpisodeCode(item)
  const nextCode = useEpisodeCode(nextEpisode.data)
  const next = useMemo(() => toNextItem(nextEpisode.data, nextCode), [nextEpisode.data, nextCode])
  const onNext = useCallback(() => {
    const episode = nextEpisode.data
    if (episode) void navigate({ ...playLink(episode), replace: true })
  }, [navigate, nextEpisode.data])

  const playerSegments = useMemo(
    () => toSegments(segments.data ?? [], session?.source.duration, Boolean(next)),
    [segments.data, session, next],
  )
  const thumbnailAt = useMemo(
    () => (session ? trickplayThumbnailer(item, session.mediaSourceId) : undefined),
    [item, session],
  )

  if (error) return <Fallback message={error} onBack={onBack} />
  if (!session || !tracks) return <Fallback />

  const isEpisode = item.Type === 'Episode'
  const title = isEpisode ? item.SeriesName : item.Name
  const subtitle = isEpisode
    ? [code, item.Name].filter(Boolean).join(' · ')
    : item.ProductionYear
      ? String(item.ProductionYear)
      : undefined

  return (
    <div {...stylex.props(styles.page)}>
      <Player
        source={session.source}
        tracks={tracks}
        title={title}
        subtitle={subtitle}
        segments={playerSegments}
        next={next}
        thumbnailAt={thumbnailAt}
        onBack={onBack}
        onNext={next ? onNext : undefined}
        onAudioChange={onAudioChange}
        onSubtitleChange={onSubtitleChange}
        onQualityChange={onQualityChange}
        onProgress={onProgress}
        onDecodeError={onDecodeError}
        style={styles.player}
      />
    </div>
  )
}

/**
 * Reports start / progress / stop for whichever session is current, including a final stop when
 * the tab closes (which skips React cleanup). Refs, so the player's callback identity is stable.
 */
function usePlaybackReporting(
  session: PlaybackSession | null,
  selection: PlaybackSelection,
  itemId: string,
) {
  const queryClient = useQueryClient()
  const latest = useRef({ session, selection })
  const startedFor = useRef<string | null>(null)
  const lastSnapshot = useRef<PlaybackSnapshot | null>(null)
  useEffect(() => {
    latest.current = { session, selection }
  }, [session, selection])

  const stop = useCallback(
    (s: PlaybackSession, snap: PlaybackSnapshot) => {
      if (startedFor.current !== s.playSessionId) return
      startedFor.current = null
      void reportStopped(s, itemId, snap).then(() => invalidateUserData(queryClient))
    },
    [itemId, queryClient],
  )

  useEffect(() => {
    const flush = () => {
      const s = latest.current.session
      if (s && lastSnapshot.current) stop(s, lastSnapshot.current)
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [stop])

  return useCallback(
    (snap: PlaybackSnapshot, reason: ProgressReason) => {
      const { session: s, selection } = latest.current
      if (!s) return
      lastSnapshot.current = snap
      if (reason === 'unload') stop(s, snap)
      else if (startedFor.current !== s.playSessionId) {
        startedFor.current = s.playSessionId
        void reportStart(s, selection, itemId, snap)
      } else void reportProgress(s, selection, itemId, snap)
    },
    [itemId, stop],
  )
}

interface FallbackProps {
  message?: string
  onBack?: () => void
}

function Fallback({ message, onBack }: FallbackProps) {
  return (
    <div {...stylex.props(styles.page, styles.center)}>
      {message && (
        <>
          <p {...stylex.props(styles.message)}>{message}</p>
          {onBack && (
            <button type="button" onClick={onBack} {...stylex.props(styles.backButton)}>
              Go back
            </button>
          )}
        </>
      )}
    </div>
  )
}

const styles = stylex.create({
  page: {
    position: 'fixed',
    inset: 0,
    backgroundColor: '#000',
    color: '#fff',
  },
  player: {
    fontFamily: fonts.sans,
  },
  center: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    fontFamily: fonts.sans,
  },
  message: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.75)',
  },
  backButton: {
    appearance: 'none',
    borderWidth: 0,
    borderRadius: 999,
    paddingBlock: 10,
    paddingInline: 20,
    fontSize: 14,
    fontWeight: 600,
    color: '#0a0a0c',
    backgroundColor: '#fff',
    cursor: 'pointer',
  },
})
