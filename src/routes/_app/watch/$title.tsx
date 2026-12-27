import * as stylex from '@stylexjs/stylex'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { createFileRoute, notFound, redirect, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { AnimatePresence, motion as m } from 'motion/react'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { useAbsoluteNumbers, useStandings } from '@/arr/queries'
import { titleHead } from '@/brand'
import { CastRail } from '@/components/CastRail'
import { EpisodeList } from '@/components/EpisodeList'
import { EpisodeBrowser } from '@/components/EpisodeBrowser'
import { Select } from '@/components/Select'
import { FactSheet } from '@/components/FactSheet'
import { ItemCard } from '@/components/ItemCard'
import { ItemHero } from '@/components/ItemHero'
import { Notice } from '@/components/Notice'
import { Rail } from '@/components/Rail'
import { SeasonTabs } from '@/components/SeasonTabs'
import { useSettled } from '@/hooks/useSettled'
import { plainText } from '@/lib/format'
import { numberEpisodes } from '@/lib/episode-numbering'
import { idFromHandle } from '@/lib/handle'
import { itemLink } from '@/lib/item-link'
import { itemFacts } from '@/lib/facts'
import { fadeUp, stagger } from '@/lib/motion'
import { queries } from '@/lib/queries'
import { defaultSeason, seasonAnchor, seasonEntries } from '@/lib/seasons'
import { useRequiredSession } from '@/lib/session'
import { MissingSeason } from '@/seerr/MissingSeason'
import { useSeerrSeries } from '@/seerr/queries'
import { SeasonHeader } from '@/seerr/SeasonHeader'
import { detail } from '@/theme/detail'
import { episode as ep } from '@/theme/episode'
import { sizes, space } from '@/theme/tokens.stylex'

/** Season and episode numbers, as on the tabs and rows. */
export interface ItemSearch {
  season?: number
  episode?: number
  start?: number
  browse?: 'seasons'
  view?: 'grid'
}

const num = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : undefined)

export const Route = createFileRoute('/_app/watch/$title')({
  validateSearch: (raw: Record<string, unknown>): ItemSearch => ({
    season: num(raw.season),
    episode: num(raw.episode),
    start: num(raw.start) !== undefined && Number(raw.start) > 0 ? num(raw.start) : undefined,
    browse: raw.browse === 'seasons' ? 'seasons' : undefined,
    view: raw.view === 'grid' ? 'grid' : undefined,
  }),
  loaderDeps: ({ search }) => search,
  // Resolve the item (and, for a deep-linked episode, its season's rows) before the route
  // commits so the morph target mounts in the same frame the previous page unmounts.
  // Seasons and episodes have no page of their own: they land on the series with that
  // tab/row open.
  loader: async ({ context: { queryClient, session }, params, deps }) => {
    const id = idFromHandle(params.title)
    if (!id) throw notFound()
    const { userId } = session
    const item = await queryClient.ensureQueryData(queries.item(userId, id)).catch(() => null)
    if (item?.SeriesId && (item.Type === 'Season' || item.Type === 'Episode')) {
      throw redirect({ ...itemLink(item), replace: true })
    }
    if (item?.Type === 'Series' && deps.season !== undefined && deps.episode !== undefined) {
      const seasons = await queryClient
        .ensureQueryData(queries.seasons(userId, id))
        .catch(() => null)
      const season = seasons?.Items?.find((s) => s.IndexNumber === deps.season)
      if (season?.Id) {
        await queryClient.ensureQueryData(queries.episodes(userId, id, season.Id)).catch(() => null)
      }
    }
    return { id, name: item?.Name ?? null }
  },
  head: ({ loaderData }) => titleHead(loaderData?.name),
  component: ItemPage,
})

function ItemPage() {
  const { id } = Route.useLoaderData()
  const { userId } = useRequiredSession()
  const item = useQuery(queries.item(userId, id))

  if (item.isError) {
    return (
      <div {...stylex.props(detail.state)}>
        <Notice
          title="Couldn’t load this title"
          text="It may have been removed from the server, or the link is wrong."
          onRetry={() => void item.refetch()}
        />
      </div>
    )
  }
  if (!item.data) return <div {...stylex.props(detail.heroSkeleton)} />

  return <ItemDetail key={id} item={item.data} userId={userId} />
}

function ItemDetail({ item, userId }: { item: BaseItemDto; userId: string }) {
  const type = item.Type
  const similar = useQuery(queries.similar(userId, item.Id ?? ''))
  const similarItems = similar.data?.Items ?? []
  const overview = plainText(item.Overview)
  const sidebar = type === 'Series'

  return (
    <article {...stylex.props(detail.page)}>
      <ItemHero item={item} userId={userId} />

      <m.div
        initial="hidden"
        animate="show"
        variants={stagger(0.03, 0.1)}
        {...stylex.props(detail.body, detail.columns, sidebar && detail.split)}
      >
        <m.div variants={fadeUp} {...stylex.props(detail.main)}>
          {overview && <p {...stylex.props(detail.overview)}>{overview}</p>}
          {sidebar && <SeriesSeasons series={item} userId={userId} />}
        </m.div>
        <m.aside variants={fadeUp} {...stylex.props(sidebar && detail.aside)}>
          <FactSheet rows={itemFacts(item)} layout={sidebar ? 'column' : 'grid'} />
        </m.aside>
      </m.div>

      {item.People && item.People.length > 0 && (
        <div {...stylex.props(styles.rails)}>
          <CastRail people={item.People} />
        </div>
      )}

      {similarItems.length > 0 && (
        <div {...stylex.props(styles.rails)}>
          <Rail title="More like this">
            {similarItems.map((s) => (
              <ItemCard key={s.Id} item={s} width={160} />
            ))}
          </Rail>
        </div>
      )}
    </article>
  )
}

/** The library's seasons plus, with Seerr connected, the ones it could still fetch. */
function SeriesSeasons({ series, userId }: { series: BaseItemDto; userId: string }) {
  const search = Route.useSearch()
  const { season: selected, episode } = search
  const [arrival] = useState(search)
  const [navigated, setNavigated] = useState(false)
  if (!navigated && search !== arrival) setNavigated(true)
  const navigate = useNavigate()
  const seasons = useQuery(queries.seasons(userId, series.Id ?? ''))
  const title = useSeerrSeries(Number(series.ProviderIds?.Tmdb) || null)
  const numbers = useAbsoluteNumbers(Number(series.ProviderIds?.Tvdb))
  const allEpisodes = useQuery({
    ...queries.episodes(userId, series.Id ?? ''),
    enabled: numbers !== null || search.view === 'grid',
  })
  const numbered =
    numbers && allEpisodes.data?.Items ? numberEpisodes(allEpisodes.data.Items, numbers) : null
  const continuous = !!numbered?.length
  const byEpisode =
    continuous &&
    search.browse !== 'seasons' &&
    selected !== 0 &&
    (episode === undefined ||
      numbered?.some(
        (e) => e.item.ParentIndexNumber === selected && e.item.IndexNumber === episode,
      ))
  // The grid draws every season at once, counting across them where the show does.
  const grid = search.view === 'grid'
  const wholeShow =
    grid && allEpisodes.data?.Items
      ? continuous
        ? [
            ...(numbered ?? []),
            ...(numberEpisodes(allEpisodes.data.Items.filter((e) => e.ParentIndexNumber === 0)) ??
              []),
          ]
        : numberEpisodes(allEpisodes.data.Items)
      : null
  const go = (search: ItemSearch) =>
    void navigate({
      ...itemLink(series),
      search,
      replace: true,
      resetScroll: false,
    })
  const standings = useStandings(title ? [title] : [])
  const entries = seasonEntries(seasons.data?.Items ?? [], title, standings)
  const active = defaultSeason(entries, selected)

  if (seasons.isPending) return <div {...stylex.props(ep.skeleton)} />
  if (!active) return null

  const seasonal = (
    <SeasonTabs
      entries={entries}
      selected={active}
      onSelect={(season) => {
        go({ season, browse: continuous && !grid ? 'seasons' : search.browse, view: search.view })
        if (wholeShow) document.getElementById(seasonAnchor(season))?.scrollIntoView()
      }}
    >
      {(entry) => {
        if (!entry.item) return title && <MissingSeason title={title} entry={entry} />
        if (wholeShow?.length) {
          return (
            <EpisodeBrowser
              episodes={wholeShow}
              userId={userId}
              absolute={continuous}
              search={search}
              revealOnMount={navigated}
              onNavigate={go}
            />
          )
        }
        return (
          <div {...stylex.props(styles.season)}>
            <SeasonHeader entry={entry} />
            <Episodes
              userId={userId}
              season={entry.item}
              expanded={episode}
              search={search}
              revealOnMount={navigated}
              onNavigate={go}
            />
          </div>
        )
      }}
    </SeasonTabs>
  )

  return (
    <div {...stylex.props(styles.season)}>
      {continuous && !grid && (
        <Select
          aria-label="Browse episodes by"
          label="Browse"
          value={byEpisode ? 'episodes' : 'seasons'}
          options={[
            { key: 'episodes', label: 'Episode number' },
            { key: 'seasons', label: 'Seasons & specials' },
          ]}
          onChange={(view) =>
            go(
              view === 'seasons'
                ? { browse: 'seasons', season: active.number, view: search.view }
                : { view: search.view },
            )
          }
        />
      )}
      {byEpisode && numbered && !grid ? (
        <EpisodeBrowser
          episodes={numbered}
          userId={userId}
          absolute
          search={search}
          revealOnMount={navigated}
          onNavigate={go}
        />
      ) : (
        seasonal
      )}
    </div>
  )
}

function Episodes({
  userId,
  season,
  expanded,
  search,
  revealOnMount,
  onNavigate,
}: {
  userId: string
  season: BaseItemDto
  expanded?: number
  search: ItemSearch
  revealOnMount: boolean
  onNavigate: (search: ItemSearch) => void
}) {
  // Switching seasons keeps the current rows on screen until the new season arrives.
  const episodes = useQuery({
    ...queries.episodes(userId, season.SeriesId ?? '', season.Id ?? ''),
    placeholderData: keepPreviousData,
  })
  const shown = useSettled(season.Id, !episodes.isPlaceholderData)
  const list = episodes.data?.Items ?? []

  if (episodes.isPending) return <div {...stylex.props(ep.skeleton)} />
  if (episodes.isError) return <Notice title="Couldn’t load episodes" />
  if (list.length === 0) return <Notice title="No episodes" />
  const numbered = numberEpisodes(list, null, season.IndexNumber ?? undefined)
  // Keep the chosen view when navigating to a short season or an inline special.
  if (numbered) {
    return (
      <EpisodeBrowser
        key={shown}
        episodes={numbered}
        userId={userId}
        absolute={false}
        search={{ ...search, season: season.IndexNumber ?? undefined }}
        revealOnMount={revealOnMount}
        onNavigate={onNavigate}
      />
    )
  }
  return (
    <AnimatePresence mode="popLayout">
      <EpisodeList
        key={shown}
        episodes={list}
        userId={userId}
        expanded={expanded}
        expandedSeason={search.season}
        revealOnMount={revealOnMount}
        search={{ browse: search.browse, view: search.view }}
      />
    </AnimatePresence>
  )
}

const styles = stylex.create({
  season: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
  },
  rails: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxl,
    maxWidth: sizes.maxContent,
    marginInline: 'auto',
    width: '100%',
  },
})
