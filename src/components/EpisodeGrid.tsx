import * as stylex from '@stylexjs/stylex'
import { Check, X } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  Button as AriaButton,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
  Popover,
  PreviewTrigger,
} from 'react-aria-components'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { episodeNumber } from '@/lib/episode-numbering'
import { episodeCode, formatDate, formatRuntime, plainText } from '@/lib/format'
import { landscapeImage } from '@/lib/images'
import { queries } from '@/lib/queries'
import { useWatchers, type Watcher } from '@/lib/watch-progress'
import { focus } from '@/theme/focus'
import { overlay } from '@/theme/glass'
import { media } from '@/theme/media'
import { colors, radii, shadows, sizes, space } from '@/theme/tokens.stylex'
import { BlurImage } from './BlurImage'
import { Button } from './Button'
import { EpisodeDetails } from './EpisodeList'
import { EpisodeWatcherAvatars, EpisodeWatchers } from './EpisodeWatchers'
import { Facts } from './Facts'

/** Every season of a show at once, opened at the episode the user is on. */
export function EpisodeGrid({
  seasons,
  userId,
  target,
  revealOnMount,
  absoluteNumbers,
  onSelect,
  onClose,
}: {
  seasons: { number: number; name: string; episodes: BaseItemDto[] }[]
  userId: string
  target?: BaseItemDto
  /** Scroll as soon as the grid mounts, rather than once the router has placed the page. */
  revealOnMount: boolean
  /** By TVDB episode id. */
  absoluteNumbers: Map<string, number> | null
  onSelect: (episode: BaseItemDto) => void
  onClose: () => void
}) {
  const watchers = useWatchers(userId, seasons[0]?.episodes[0]?.SeriesId)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [selection, setSelection] = useState(target?.Id)
  // URL/history changes must also discard the old preview before anything is rendered.
  if (selection !== target?.Id) {
    setSelection(target?.Id)
    setPreviewId(null)
  }
  const regular = seasons
    .filter((s) => s.number !== 0)
    .flatMap((s) => s.episodes)
    .filter((e) => e.LocationType !== 'Virtual')
  const current = regular[regular.findLastIndex((e) => e.UserData?.Played) + 1]
  const currentRef = useRef<HTMLLIElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const router = useRouter()
  const [onArrival] = useState(!revealOnMount)
  useEffect(() => {
    const reveal = () => {
      currentRef.current?.scrollIntoView({ block: 'center' })
      selectedRef.current?.scrollIntoView({ block: 'nearest' })
    }
    if (!onArrival) return reveal()
    // Opening the page resets or restores its scroll, and a restored position wins.
    const unsubscribe = router.subscribe('onRendered', () => {
      unsubscribe()
      if (window.scrollY === 0) reveal()
    })
    return unsubscribe
  }, [router, onArrival])
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [target?.Id])

  return (
    <>
      <div {...stylex.props(styles.seasons)}>
        {seasons.map(({ number, name, episodes }, i) => (
          <section key={number} {...stylex.props(styles.season(seasons.length - i))}>
            <h3 {...stylex.props(styles.seasonName)}>{name}</h3>
            <ol aria-label={name} {...stylex.props(styles.grid)}>
              {episodes.map((item) => {
                const number = episodeNumber(item, absoluteNumbers)
                const selected = item.Id === target?.Id
                const previewing = !target && previewId !== null && previewId === item.Id
                const played = item.UserData?.Played
                const progress = item.UserData?.PlayedPercentage ?? 0
                const still = landscapeImage(item, 400)
                const special = item.ParentIndexNumber === 0
                const people = watchers.get(item.Id ?? '')
                const missing = item.LocationType === 'Virtual'
                const label = `${special ? `Special ${item.IndexNumber}` : `Episode ${number}`}: ${item.Name ?? ''} · ${episodeCode(item) ?? ''}${missing ? ' · Not in library' : played ? ' · Watched' : progress > 0 ? ' · In progress' : ''}${people ? ` · ${people.map((p) => p.name).join(', ')}` : ''}`
                return (
                  <li key={item.Id} ref={item === current ? currentRef : undefined}>
                    <PreviewTrigger
                      delay={50}
                      isDisabled={!!target}
                      isOpen={previewing}
                      onOpenChange={(open) => {
                        if (open && !target) setPreviewId(item.Id ?? null)
                        else setPreviewId((current) => (current === item.Id ? null : current))
                      }}
                    >
                      <AriaButton
                        ref={selected ? selectedRef : undefined}
                        onPress={() => {
                          setPreviewId(null)
                          onSelect(item)
                        }}
                        aria-label={label}
                        {...stylex.props(
                          focus.ring,
                          styles.tile,
                          missing && styles.missing,
                          selected && styles.selected,
                        )}
                      >
                        <BlurImage
                          src={still?.url}
                          alt=""
                          loading="lazy"
                          style={[media.fill, played && styles.stillWatched]}
                        />
                        <span {...stylex.props(media.fill, styles.shade)} />
                        <span {...stylex.props(styles.front)}>
                          {special ? `SP${item.IndexNumber}` : number}
                        </span>
                        {played && (
                          <Check
                            size={14}
                            weight="bold"
                            aria-hidden
                            {...stylex.props(styles.check)}
                          />
                        )}
                        <EpisodeWatcherAvatars
                          people={people}
                          size={22}
                          max={3}
                          style={styles.front}
                        />
                        {!played && progress > 0 && (
                          <span
                            aria-hidden
                            {...stylex.props(styles.progress)}
                            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                          />
                        )}
                      </AriaButton>
                      {/* Unmount immediately: a delayed/animated close must not overlap the next card. */}
                      {previewing && (
                        <Popover
                          aria-label={label}
                          placement="bottom start"
                          {...stylex.props(styles.popover)}
                        >
                          {/* Popover caps its own height, so the card inside may outgrow it instead of scrolling. */}
                          <div {...stylex.props(styles.preview)}>
                            <EpisodePreview
                              episode={item}
                              userId={userId}
                              people={people}
                              absoluteNumbers={absoluteNumbers}
                            />
                          </div>
                        </Popover>
                      )}
                    </PreviewTrigger>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>
      <ModalOverlay
        isOpen={!!target}
        onOpenChange={(open) => !open && onClose()}
        isDismissable
        {...stylex.props(overlay.backdrop, styles.backdrop)}
      >
        <Modal {...stylex.props(overlay.sheet, styles.modal)}>
          <Dialog aria-label="Episode details" {...stylex.props(styles.dialog)}>
            <Button aria-label="Close episode details" onPress={onClose} style={styles.close}>
              <X size={18} />
            </Button>
            {target && (
              <EpisodePreview
                episode={target}
                userId={userId}
                people={watchers.get(target.Id ?? '')}
                absoluteNumbers={absoluteNumbers}
                interactive
              />
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  )
}

/** The hover card shows what the grid already has; only the dialog fetches full metadata. */
function EpisodePreview({
  episode: item,
  userId,
  people,
  absoluteNumbers,
  interactive = false,
}: {
  episode: BaseItemDto
  userId: string
  people?: readonly Watcher[]
  absoluteNumbers: Map<string, number> | null
  interactive?: boolean
}) {
  const details = useQuery({
    ...queries.item(userId, item.Id ?? ''),
    staleTime: 60_000,
    enabled: interactive,
  })
  const episode = (interactive && details.data) || item
  const still = landscapeImage(episode, 800)
  const overview = plainText(episode.Overview)
  return (
    <div aria-busy={details.isFetching}>
      {interactive && still && (
        <div {...stylex.props(styles.picture)}>
          <BlurImage src={still.url} blurhash={still.blurhash} alt="" style={media.fill} />
          <span {...stylex.props(styles.badge)}>
            {episode.ParentIndexNumber === 0
              ? `SP${episode.IndexNumber}`
              : episodeNumber(item, absoluteNumbers)}
          </span>
        </div>
      )}
      <div {...stylex.props(styles.content, !interactive && styles.compact)}>
        <Heading slot="title" {...stylex.props(styles.title)}>
          {episode.Name}
        </Heading>
        <Facts
          items={[
            episodeCode(episode),
            formatDate(episode.PremiereDate),
            formatRuntime(episode.RunTimeTicks),
            episode.LocationType === 'Virtual'
              ? 'Not in library'
              : episode.UserData?.Played && 'Watched',
          ]}
          style={styles.meta}
        />
        <EpisodeWatchers people={people} style={styles.watchers} />
        {overview && (
          <p {...stylex.props(styles.overview, !interactive && styles.clamped)}>{overview}</p>
        )}
        {interactive && (
          <EpisodeDetails
            episode={episode}
            userId={userId}
            showActions={episode.LocationType !== 'Virtual'}
          />
        )}
        {interactive && details.isError && (
          <p role="status" {...stylex.props(styles.meta)}>
            Couldn’t load full details.
          </p>
        )}
      </div>
    </div>
  )
}

const styles = stylex.create({
  seasons: { display: 'flex', flexDirection: 'column', gap: space.lg, isolation: 'isolate' },
  /** Earlier seasons stack higher, so a later one's tiles pass under the pinned name. */
  season: (zIndex: number) => ({ position: 'relative', zIndex }),
  seasonName: {
    position: 'sticky',
    top: sizes.navHeight,
    zIndex: 1,
    paddingBlock: space.sm,
    fontSize: 15,
    fontWeight: 600,
    backgroundColor: colors.bg,
    // Covers the tiles that would show around the floating nav.
    boxShadow: `0 calc(-0.5 * ${sizes.navHeight}) 0 ${colors.bg}, 0 calc(-1 * ${sizes.navHeight}) 0 ${colors.bg}`,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))',
    gap: space.sm,
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  tile: {
    scrollMarginTop: `calc(${sizes.navHeight} + ${space.xxxl})`,
    position: 'relative',
    display: 'grid',
    placeItems: 'start',
    alignContent: 'space-between',
    width: '100%',
    height: 64,
    padding: 7,
    lineHeight: 1.2,
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: { default: colors.border, ':hover': colors.borderStrong },
    borderRadius: radii.md,
    backgroundColor: { default: colors.bgElevated, ':hover': colors.bgHover },
    color: colors.text,
    fontSize: 15,
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums',
    cursor: 'pointer',
  },
  stillWatched: { opacity: 0.35 },
  /** Darkest where the number, check and people sit. */
  shade: {
    backgroundImage:
      'linear-gradient(to bottom, rgba(0, 0, 0, 0.8), rgba(0, 0, 0, 0.3) 50%, rgba(0, 0, 0, 0.75))',
  },
  front: { position: 'relative' },
  missing: { borderStyle: 'dashed', color: colors.textMuted },
  selected: { borderColor: colors.focusRing },
  check: { position: 'absolute', top: 8, right: 8 },
  watchers: { marginTop: space.sm },
  progress: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 3,
    backgroundColor: colors.progress,
  },
  popover: { outline: 'none', pointerEvents: 'none' },
  preview: {
    width: 260,
    maxWidth: 'calc(100vw - 24px)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.borderStrong,
    borderRadius: radii.lg,
    backgroundColor: colors.bgElevated,
    boxShadow: shadows.popover,
  },
  backdrop: {
    alignItems: { default: 'center', '@media (max-width: 720px)': 'flex-end' },
    paddingTop: 0,
    paddingInline: { default: space.md, '@media (max-width: 720px)': 0 },
  },
  modal: {
    maxWidth: 440,
    maxHeight: '82dvh',
    overflowY: 'auto',
    backgroundColor: colors.bgElevated,
    borderRadius: { default: radii.lg, '@media (max-width: 720px)': `${radii.xl} ${radii.xl} 0 0` },
  },
  dialog: { position: 'relative', outline: 'none' },
  close: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    zIndex: 1,
    width: 32,
    height: 32,
    paddingInline: 0,
    paddingBlock: 0,
    borderRadius: radii.full,
    backgroundColor: colors.scrim,
    color: colors.text,
  },
  picture: { position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden' },
  badge: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    padding: `${space.xs} ${space.sm}`,
    borderRadius: radii.xs,
    fontSize: 12,
    backgroundColor: colors.scrim,
    color: colors.text,
  },
  content: { padding: space.lg },
  compact: { padding: space.md },
  title: { fontSize: 17, lineHeight: 1.4, fontWeight: 600, marginBottom: space.xs },
  meta: { fontSize: 12, lineHeight: 1.5, color: colors.textMuted },
  overview: { fontSize: 13, lineHeight: 1.5, color: colors.textMuted, marginTop: space.md },
  clamped: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 2,
    overflow: 'hidden',
    marginTop: space.sm,
  },
})
