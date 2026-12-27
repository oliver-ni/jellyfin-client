import * as stylex from '@stylexjs/stylex'
import { useQuery } from '@tanstack/react-query'
import { createLink, Link } from '@tanstack/react-router'
import { Check, Play } from '@phosphor-icons/react'
import { AnimatePresence, motion as m } from 'motion/react'
import { useCallback, useLayoutEffect, useRef, type Ref } from 'react'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { useMorphHandoff, useMorphTarget } from '@/hooks/useMorphTarget'
import { formatDate, formatRuntime, plainText, remainingMinutes, streamLabels } from '@/lib/format'
import { landscapeImage } from '@/lib/images'
import { itemLink, onPage, playLink } from '@/lib/item-link'
import { fadeUp, springs, stagger, vanish } from '@/lib/motion'
import { queries } from '@/lib/queries'
import { useWatchers, type Watcher } from '@/lib/watch-progress'
import { episode as ep, STILL_WIDTH } from '@/theme/episode'
import { focus } from '@/theme/focus'
import { media, playPill } from '@/theme/media'
import { text } from '@/theme/text'
import { colors, motion, radii, space } from '@/theme/tokens.stylex'
import { BlurImage } from './BlurImage'
import { EpisodeWatcherAvatars, EpisodeWatchers } from './EpisodeWatchers'
import { Facts } from './Facts'
import { UserDataToggles } from './UserDataToggles'

export interface EpisodeListProps {
  episodes: readonly BaseItemDto[]
  userId: string
  /** Number of the episode whose details are open in place. */
  expanded?: number
  expandedSeason?: number
  /** Scroll to the expanded episode when the list mounts with it already open. */
  revealOnMount: boolean
  /** By TVDB episode id. */
  absoluteNumbers: Map<string, number> | null
  /** Root element; needed by `AnimatePresence mode="popLayout"` to take an exiting list out of flow. */
  ref?: Ref<HTMLOListElement>
}

const MotionLink = createLink(m.a)

export function EpisodeList({
  episodes,
  userId,
  expanded,
  expandedSeason,
  revealOnMount,
  absoluteNumbers,
  ref,
}: EpisodeListProps) {
  const watchers = useWatchers(userId, episodes[0]?.SeriesId)
  return (
    <m.ol
      ref={ref}
      initial="hidden"
      animate="show"
      exit={vanish}
      variants={stagger()}
      {...stylex.props(ep.list)}
    >
      {episodes.map((e) => (
        <EpisodeRow
          key={e.Id}
          episode={e}
          userId={userId}
          people={watchers.get(e.Id ?? '')}
          expanded={
            expanded !== undefined &&
            e.IndexNumber === expanded &&
            (expandedSeason === undefined || e.ParentIndexNumber === expandedSeason)
          }
          revealOnMount={revealOnMount}
          absoluteNumber={absoluteNumbers?.get(e.ProviderIds?.Tvdb ?? '')}
        />
      ))}
    </m.ol>
  )
}

interface EpisodeRowProps {
  episode: BaseItemDto
  userId: string
  /** The others on this episode. */
  people?: readonly Watcher[]
  expanded: boolean
  revealOnMount: boolean
  absoluteNumber?: number
}

function EpisodeRow({
  episode,
  userId,
  people,
  expanded,
  revealOnMount,
  absoluteNumber,
}: EpisodeRowProps) {
  const details = useQuery({ ...queries.item(userId, episode.Id ?? ''), enabled: expanded })
  const id = episode.Id ?? ''
  const link = itemLink(episode)
  const still = landscapeImage(episode, STILL_WIDTH * 2)
  const progress = episode.UserData?.PlayedPercentage ?? 0
  const played = episode.UserData?.Played ?? false
  const overview = plainText(episode.Overview)
  const sub = [
    absoluteNumber && `S${episode.ParentIndexNumber} E${episode.IndexNumber}`,
    formatRuntime(episode.RunTimeTicks),
    formatDate(episode.PremiereDate),
  ]
    .filter(Boolean)
    .join('  ·  ')
  const place = sessionStorage.getItem('place')
  const rowRef = useRef<HTMLLIElement>(null)
  const stillRef = useRef<HTMLAnchorElement>(null)

  const scrollIntoView = useCallback((behavior: ScrollBehavior) => {
    const row = rowRef.current
    if (!row) return
    const { top, bottom } = row.getBoundingClientRect()
    const viewport = window.innerHeight
    if (top >= 0 && bottom <= viewport) return
    const far = Math.abs((top + bottom) / 2 - viewport / 2) > viewport
    row.scrollIntoView({ block: 'center', behavior: far ? 'instant' : behavior })
  }, [])

  // A list remounted by navigating within the page scrolls after layout; opening the page stays at the top.
  // In-place expansion glides after its height animation; Motion's measurements cancel earlier glides.
  const lastExpanded = useRef(expanded)
  useLayoutEffect(() => {
    const arriving = lastExpanded.current === expanded
    lastExpanded.current = expanded
    if (!expanded || !arriving || !revealOnMount) return
    const frame = requestAnimationFrame(() => scrollIntoView('instant'))
    return () => cancelAnimationFrame(frame)
  }, [expanded, revealOnMount, scrollIntoView])

  const source = useMorphTarget(id, 'landscape', stillRef)
  useMorphHandoff(stillRef, id, 'landscape', still?.url, (to) => !onPage(to, link))

  return (
    <m.li
      ref={rowRef}
      variants={fadeUp}
      initial={source ? false : undefined}
      {...stylex.props(ep.row, styles.row, expanded && styles.rowExpanded, stylex.defaultMarker())}
    >
      <MotionLink
        ref={stillRef}
        data-morph={id}
        {...playLink(episode)}
        aria-label={`Play ${episode.Name ?? 'episode'}`}
        {...stylex.props(focus.ring, ep.still)}
      >
        <BlurImage src={still?.url} blurhash={still?.blurhash} alt="" style={media.fill} />
        <span {...stylex.props(media.hoverScrim)}>
          <span {...stylex.props(media.playBadge)}>
            <Play size={16} weight="fill" />
          </span>
        </span>
        {played && !progress && (
          <span {...stylex.props(media.cornerBadge)}>
            <Check size={12} weight="bold" />
          </span>
        )}
        {place === 'b' && (
          <EpisodeWatcherAvatars
            people={people}
            size={16}
            max={4}
            style={[styles.watcherAvatars, styles.onStill]}
          />
        )}
        {progress > 0 && (
          <span {...stylex.props(media.progressTrack)}>
            <span {...stylex.props(media.progressBar)} style={{ width: `${progress}%` }} />
          </span>
        )}
      </MotionLink>
      <div {...stylex.props(ep.body)}>
        <div {...stylex.props(styles.top)}>
          <Link
            {...link}
            search={expanded ? { season: link.search.season } : link.search}
            replace
            resetScroll={false}
            aria-expanded={expanded}
            {...stylex.props(focus.ring, ep.heading, styles.titleLink)}
          >
            <span {...stylex.props(ep.number)}>{absoluteNumber ?? episode.IndexNumber ?? '–'}</span>
            <span {...stylex.props(ep.title, styles.title, played && styles.titlePlayed)}>
              {episode.Name}
            </span>
          </Link>
          <EpisodeWatchers people={people} max={3} style={styles.watchers} />
        </div>
        <div {...stylex.props(styles.subLine)}>
          {sub && <p {...stylex.props(ep.sub)}>{sub}</p>}
          {place !== 'b' && (
            <EpisodeWatcherAvatars
              people={people}
              size={place === 'a' ? 16 : place === 'c' ? 9 : 22}
              max={4}
              style={[styles.watcherAvatars, place === 'a' && styles.overlap]}
            />
          )}
        </div>
        {overview && (
          <p {...stylex.props(ep.overview, expanded ? styles.overviewFull : text.clamp2)}>
            {overview}
          </p>
        )}
        <AnimatePresence initial={false}>
          {expanded && (
            <m.div
              key="details"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={springs.gentle}
              onAnimationComplete={() => {
                if (lastExpanded.current) scrollIntoView('smooth')
              }}
              {...stylex.props(styles.details)}
            >
              <EpisodeDetails episode={details.data ?? episode} userId={userId} />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </m.li>
  )
}

export function EpisodeDetails({
  episode,
  userId,
  showActions = true,
}: {
  episode: BaseItemDto
  userId: string
  showActions?: boolean
}) {
  const remaining = remainingMinutes(episode)
  const { video, audio, subtitles } = streamLabels(episode)

  return (
    <div {...stylex.props(styles.detailsInner)}>
      {showActions && (
        <div {...stylex.props(styles.actions)}>
          <Link {...playLink(episode)} {...stylex.props(focus.ring, playPill.base, playPill.small)}>
            <Play size={16} weight="fill" />
            {remaining ? `Resume · ${remaining} min left` : 'Play'}
          </Link>
          <UserDataToggles userId={userId} item={episode} size={16} />
        </div>
      )}
      <div {...stylex.props(styles.facts)}>
        <Facts items={[video, audio.join(', ')]} />
        {subtitles.length > 0 && <p>Subtitles: {subtitles.join(', ')}</p>}
      </div>
    </div>
  )
}

const styles = stylex.create({
  row: {
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.surface,
    },
    transitionProperty: 'background-color',
    transitionDuration: motion.fast,
  },
  rowExpanded: {
    backgroundColor: colors.surface,
  },
  top: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  watchers: {
    display: { default: 'flex', '@media (max-width: 720px)': 'none' },
    flexShrink: 0,
    justifyContent: 'flex-end',
    maxWidth: '60%',
  },
  subLine: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  watcherAvatars: {
    display: { default: 'none', '@media (max-width: 720px)': 'flex' },
  },
  overlap: { gap: 0, paddingRight: 4 },
  onStill: { gap: 0, paddingRight: 4, position: 'absolute', right: 6, bottom: 6, zIndex: 1 },
  titleLink: {
    minWidth: 0,
    borderRadius: radii.xs,
  },
  title: {
    textDecoration: {
      default: 'none',
      [stylex.when.ancestor(':hover')]: 'underline',
    },
    textUnderlineOffset: 3,
    textDecorationColor: colors.borderStrong,
  },
  titlePlayed: {
    color: colors.textMuted,
  },
  overviewFull: {
    whiteSpace: 'pre-line',
  },
  details: {
    overflow: 'hidden',
  },
  detailsInner: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    paddingTop: space.md,
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
  },
  facts: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxs,
    fontSize: 13,
    color: colors.textFaint,
  },
})
