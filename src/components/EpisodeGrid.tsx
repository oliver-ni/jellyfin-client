import * as stylex from '@stylexjs/stylex'
import { Check, X } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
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
import type { NumberedEpisode } from '@/lib/episode-numbering'
import { episodeCode, formatDate, formatRuntime, plainText } from '@/lib/format'
import { landscapeImage } from '@/lib/images'
import { queries } from '@/lib/queries'
import { focus } from '@/theme/focus'
import { overlay } from '@/theme/glass'
import { media } from '@/theme/media'
import { colors, radii, shadows, sizes, space } from '@/theme/tokens.stylex'
import { BlurImage } from './BlurImage'
import { Button } from './Button'
import { EpisodeDetails } from './EpisodeList'
import { EpisodeWatcherAvatars, EpisodeWatchers } from './EpisodeWatchers'
import { Facts } from './Facts'

const FILL = localStorage.getItem('mock.fill') === 'title' ? 'title' : 'art'

export function EpisodeGrid({
  episodes,
  userId,
  target,
  revealOnMount,
  onSelect,
  onClose,
}: {
  episodes: NumberedEpisode[]
  userId: string
  target?: NumberedEpisode
  /** Whether opening the grid should bring the episode you're on into view. */
  revealOnMount: boolean
  onSelect: (episode: NumberedEpisode) => void
  onClose: () => void
}) {
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [selection, setSelection] = useState(target?.item.Id)
  // URL/history changes must also discard the old preview before anything is rendered.
  if (selection !== target?.item.Id) {
    setSelection(target?.item.Id)
    setPreviewId(null)
  }
  const selectedRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [target?.item.Id])

  const current = episodes.find(
    ({ item }) => item.LocationType !== 'Virtual' && !item.UserData?.Played,
  )?.item.Id
  const currentRef = useRef<HTMLLIElement>(null)
  const [reveal] = useState(revealOnMount && !target)
  useEffect(() => {
    if (reveal) currentRef.current?.scrollIntoView({ block: 'center' })
  }, [reveal])

  // Specials last, as on the season tabs.
  const numberOf = ({ item }: NumberedEpisode) => item.ParentIndexNumber ?? 0
  const seasons = [...new Set(episodes.map(numberOf))]
    .sort((a, b) => (a || Infinity) - (b || Infinity))
    .map((season) => ({ season, episodes: episodes.filter((e) => numberOf(e) === season) }))

  return (
    <>
      {seasons.map(({ season, episodes }, i) => (
        <section key={season} {...stylex.props(styles.season, styles.layer(seasons.length - i))}>
          {seasons.length > 1 && (
            <h3 {...stylex.props(styles.seasonName)}>
              {episodes[0].item.SeasonName ?? `Season ${season}`}
            </h3>
          )}
          <ol aria-label="Episode grid" {...stylex.props(styles.grid)}>
            {episodes.map((episode) => {
              const { item, number } = episode
              const selected = item.Id === target?.item.Id
              const previewing = !target && previewId !== null && previewId === item.Id
              const played = item.UserData?.Played
              const progress = item.UserData?.PlayedPercentage ?? 0
              const special = item.ParentIndexNumber === 0
              const missing = item.LocationType === 'Virtual'
              const label = `${special ? `Special ${item.IndexNumber}` : `Episode ${number}`}: ${item.Name ?? ''} · ${episodeCode(item) ?? ''}${missing ? ' · Not in library' : played ? ' · Watched' : progress > 0 ? ' · In progress' : ''}`
              return (
                <li key={item.Id} ref={item.Id === current ? currentRef : undefined}>
                  <PreviewTrigger
                    delay={300}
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
                        onSelect(episode)
                      }}
                      aria-label={label}
                      {...stylex.props(
                        focus.ring,
                        styles.tile,
                        FILL === 'title' && styles.tall,
                        played && styles.watched,
                        missing && styles.missing,
                        selected && styles.selected,
                      )}
                    >
                      {FILL === 'art' && (
                        <>
                          <BlurImage
                            src={landscapeImage(item, 300)?.url}
                            blurhash={landscapeImage(item, 300)?.blurhash}
                            alt=""
                            loading="lazy"
                            style={[media.fill, played && styles.artWatched]}
                          />
                          <span {...stylex.props(media.fill, styles.shade)} />
                        </>
                      )}
                      <span {...stylex.props(styles.front)}>
                        {special ? `SP${item.IndexNumber}` : number}
                        {FILL === 'title' && (
                          <span {...stylex.props(styles.name)}>{item.Name}</span>
                        )}
                      </span>
                      {played && <Check size={12} aria-hidden {...stylex.props(styles.check)} />}
                      <EpisodeWatcherAvatars episode={item} size={22} max={3} style={styles.front} />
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
                        maxHeight={560}
                        {...stylex.props(styles.preview)}
                      >
                        <EpisodePreview episode={episode} userId={userId} />
                      </Popover>
                    )}
                  </PreviewTrigger>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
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
            {target && <EpisodePreview episode={target} userId={userId} interactive />}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  )
}

/** Fetch full metadata only for an open preview; never 1,224 individual item requests. */
function EpisodePreview({
  episode: { item, number },
  userId,
  interactive = false,
}: {
  episode: NumberedEpisode
  userId: string
  interactive?: boolean
}) {
  const details = useQuery({ ...queries.item(userId, item.Id ?? ''), staleTime: 60_000 })
  const episode = details.data ?? item
  const still = landscapeImage(episode, 800)
  const overview = plainText(episode.Overview)
  return (
    <div aria-busy={details.isFetching}>
      {still && (
        <div {...stylex.props(styles.picture)}>
          <BlurImage src={still.url} blurhash={still.blurhash} alt="" style={media.fill} />
          <span {...stylex.props(styles.badge)}>
            {episode.ParentIndexNumber === 0 ? `SP${episode.IndexNumber}` : number}
          </span>
        </div>
      )}
      <div {...stylex.props(styles.content)}>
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
        <EpisodeWatchers episode={episode} style={styles.watchers} />
        {overview && <p {...stylex.props(styles.overview)}>{overview}</p>}
        <EpisodeDetails
          episode={episode}
          userId={userId}
          showActions={interactive && episode.LocationType !== 'Virtual'}
        />
        {details.isError && (
          <p role="status" {...stylex.props(styles.meta)}>
            Couldn’t load full details.
          </p>
        )}
      </div>
    </div>
  )
}

const styles = stylex.create({
  season: {
    marginTop: { default: space.lg, ':first-of-type': 0 },
  },
  // Earlier seasons sit above later ones, so a name never covers the season before it.
  layer: (zIndex: number) => ({ position: 'relative', zIndex }),
  seasonName: {
    position: 'sticky',
    top: sizes.navHeight,
    zIndex: 1,
    paddingBlock: space.sm,
    fontSize: 15,
    fontWeight: 600,
    backgroundColor: colors.bg,
    // Hides the tiles scrolling between the name and the top of the window.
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
    fontSize: 14,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    cursor: 'pointer',
  },
  tall: { height: 92 },
  front: { position: 'relative', textAlign: 'start' },
  artWatched: { filter: 'grayscale(0.6) brightness(0.5)' },
  shade: {
    backgroundImage:
      'linear-gradient(to bottom, rgb(0 0 0 / 0.7), rgb(0 0 0 / 0.25) 50%, rgb(0 0 0 / 0.6))',
  },
  name: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 2,
    overflow: 'hidden',
    marginTop: 2,
    fontSize: 11,
    fontWeight: 400,
    lineHeight: 1.3,
    textAlign: 'start',
    color: colors.textMuted,
  },
  watched: {
    color: colors.textMuted,
    fontWeight: 500,
    backgroundColor: { default: colors.bg, ':hover': colors.bg },
    borderColor: { default: colors.surface, ':hover': colors.borderStrong },
  },
  missing: { borderStyle: 'dashed', color: colors.textMuted },
  selected: { borderColor: colors.focusRing },
  check: { position: 'absolute', top: 9, right: 8, color: colors.textMuted },
  watchers: { marginTop: space.sm },
  progress: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 3,
    backgroundColor: colors.progress,
  },
  preview: {
    width: 330,
    maxWidth: 'calc(100vw - 24px)',
    overflowY: 'auto',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.borderStrong,
    borderRadius: radii.lg,
    backgroundColor: colors.bgElevated,
    boxShadow: shadows.popover,
    outline: 'none',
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
  title: { fontSize: 17, lineHeight: 1.4, fontWeight: 600, marginBottom: space.xs },
  meta: { fontSize: 12, lineHeight: 1.5, color: colors.textMuted },
  overview: { fontSize: 13, lineHeight: 1.5, color: colors.textMuted, marginTop: space.md },
})
