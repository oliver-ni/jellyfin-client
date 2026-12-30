import * as stylex from '@stylexjs/stylex'
import { GridFour, ListBullets } from '@phosphor-icons/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { createFileRoute, notFound, redirect, useNavigate } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { AnimatePresence, motion as m } from 'motion/react'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { useAbsoluteNumbers, useStandings } from '@/arr/queries'
import { titleHead } from '@/brand'
import { CastRail } from '@/components/CastRail'
import { EpisodeList } from '@/components/EpisodeList'
import { EpisodeGrid } from '@/components/EpisodeGrid'
import { FactSheet } from '@/components/FactSheet'
import { ItemCard } from '@/components/ItemCard'
import { ItemHero } from '@/components/ItemHero'
import { Notice } from '@/components/Notice'
import { Rail } from '@/components/Rail'
import { SeasonTabs } from '@/components/SeasonTabs'
import { Segmented } from '@/components/Segmented'
import { useSettled } from '@/hooks/useSettled'
import { plainText } from '@/lib/format'
import { idFromHandle } from '@/lib/handle'
import { itemLink } from '@/lib/item-link'
import { itemFacts } from '@/lib/facts'
import { fadeUp, stagger } from '@/lib/motion'
import { queries } from '@/lib/queries'
import { catchUp, defaultSeason, seasonEntries, type SeasonEntry } from '@/lib/seasons'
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
  view?: 'grid'
}

const num = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : undefined)

export const Route = createFileRoute('/_app/watch/$title')({
  validateSearch: (raw: Record<string, unknown>): ItemSearch => ({
    season: num(raw.season),
    episode: num(raw.episode),
    view: raw.view === 'grid' ? 'grid' : undefined,
  }),
  loaderDeps: ({ search }) => search,
  // Resolve the item and the episodes it opens on before the route commits, so the morph target
  // mounts in the same frame the previous page unmounts, and the page is tall enough to restore its
  // scroll. Switching seasons or views on the page itself doesn't wait.
  // Seasons and episodes have no page of their own: they land on the series with that
  // tab/row open.
  loader: async ({ context: { queryClient, session }, params, deps, cause }) => {
    const id = idFromHandle(params.title)
    if (!id) throw notFound()
    const { userId } = session
    const item = await queryClient.ensureQueryData(queries.item(userId, id)).catch(() => null)
    if (item?.SeriesId && (item.Type === 'Season' || item.Type === 'Episode')) {
      throw redirect({ ...itemLink(item), replace: true })
    }
    const wait = cause !== 'stay' || (deps.episode !== undefined && deps.view !== 'grid')
    if (item?.Type === 'Series' && wait) {
      const seasons = await queryClient
        .ensureQueryData(queries.seasons(userId, id))
        .catch(() => null)
      const season = defaultSeason(
        seasonEntries(seasons?.Items ?? [], null, undefined),
        deps.season,
      )
      const seasonId = deps.view === 'grid' ? undefined : season?.item?.Id
      if (deps.view === 'grid' || seasonId) {
        await queryClient.ensureQueryData(queries.episodes(userId, id, seasonId)).catch(() => null)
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
  const { season: selected, episode, view } = search
  const [arrival] = useState(search)
  const [navigated, setNavigated] = useState(false)
  if (!navigated && search !== arrival) setNavigated(true)
  const navigate = useNavigate()
  const title = useSeerrSeries(Number(series.ProviderIds?.Tmdb) || null)
  const standings = useStandings(title ? [title] : [])
  const seasons = useQuery({
    ...queries.seasons(userId, series.Id ?? ''),
    refetchInterval: ({ state: { data } }) =>
      seasonEntries(data?.Items ?? [], title, standings).some((e) =>
        catchUp(e.expected, e.item?.ChildCount ?? 0),
      ) && 5_000,
  })
  const numbers = useAbsoluteNumbers(Number(series.ProviderIds?.Tvdb))
  const go = useCallback(
    (search: ItemSearch) =>
      void navigate({
        ...itemLink(series),
        search,
        replace: true,
        resetScroll: false,
      }),
    [navigate, series],
  )
  const entries = seasonEntries(seasons.data?.Items ?? [], title, standings)
  const active = defaultSeason(entries, selected)

  if (seasons.isPending) return <div {...stylex.props(ep.skeleton)} />
  if (!active) return null

  return (
    <div {...stylex.props(styles.season)}>
      <Segmented
        label="Episode view"
        options={[
          { key: 'list', label: 'List', icon: <ListBullets size={18} /> },
          { key: 'grid', label: 'Grid', icon: <GridFour size={18} /> },
        ]}
        selected={view ?? 'list'}
        onChange={(view) => go({ ...search, view: view === 'grid' ? view : undefined })}
        style={styles.view}
      />
      {view === 'grid' ? (
        <AllSeasons
          userId={userId}
          seriesId={series.Id ?? ''}
          entries={entries}
          search={search}
          revealOnMount={navigated}
          absoluteNumbers={numbers}
          onNavigate={go}
        />
      ) : (
        <SeasonTabs entries={entries} selected={active} onSelect={(season) => go({ season })}>
          {(entry) => {
            if (!entry.item) return title && <MissingSeason title={title} entry={entry} />
            return (
              <div {...stylex.props(styles.panel)}>
                <SeasonHeader entry={entry} />
                <Episodes
                  userId={userId}
                  season={entry.item}
                  expected={entry.expected}
                  expanded={episode}
                  expandedSeason={selected}
                  revealOnMount={navigated}
                  absoluteNumbers={numbers}
                />
              </div>
            )
          }}
        </SeasonTabs>
      )}
    </div>
  )
}

/** The library's episodes as a grid, season by season. */
function AllSeasons({
  userId,
  seriesId,
  entries,
  search,
  revealOnMount,
  absoluteNumbers,
  onNavigate,
}: {
  userId: string
  seriesId: string
  entries: SeasonEntry[]
  search: ItemSearch
  revealOnMount: boolean
  absoluteNumbers: Map<string, number> | null
  onNavigate: (search: ItemSearch) => void
}) {
  const episodes = useQuery({
    ...queries.episodes(userId, seriesId),
    refetchInterval: ({ state: { data } }) =>
      entries.some((e) =>
        catchUp(
          e.expected,
          data?.Items?.filter((i) => i.ParentIndexNumber === e.number).length ?? 0,
        ),
      ) && 5_000,
  })
  const list = episodes.data?.Items ?? []
  // Stable, so that opening an episode doesn't render every tile again.
  const select = useCallback(
    (e: BaseItemDto) => onNavigate({ ...itemLink(e).search, view: 'grid' }),
    [onNavigate],
  )

  if (episodes.isPending) return <div {...stylex.props(ep.skeleton)} />
  if (episodes.isError) return <Notice title="Couldn’t load episodes" />
  if (list.length === 0) return <Notice title="No episodes" />
  return (
    <EpisodeGrid
      seasons={entries
        .map(({ number, name, item }) => ({
          number,
          name,
          episodes: item ? list.filter((e) => e.SeasonId === item.Id) : [],
        }))
        .filter((s) => s.episodes.length > 0)}
      userId={userId}
      target={
        search.episode === undefined
          ? undefined
          : list.find(
              (e) => e.IndexNumber === search.episode && e.ParentIndexNumber === search.season,
            )
      }
      revealOnMount={revealOnMount}
      absoluteNumbers={absoluteNumbers}
      onSelect={select}
      onClose={() => onNavigate({ season: search.season, view: 'grid' })}
    />
  )
}

function Episodes({
  userId,
  season,
  expected,
  expanded,
  expandedSeason,
  revealOnMount,
  absoluteNumbers,
}: {
  userId: string
  season: BaseItemDto
  expected?: number
  expanded?: number
  expandedSeason?: number
  revealOnMount: boolean
  absoluteNumbers: Map<string, number> | null
}) {
  // Switching seasons keeps the current rows on screen until the new season arrives.
  const episodes = useQuery({
    ...queries.episodes(userId, season.SeriesId ?? '', season.Id ?? ''),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state: { data } }) => catchUp(expected, data?.Items?.length ?? 0),
  })
  const shown = useSettled(season.Id, !episodes.isPlaceholderData)
  const list = episodes.data?.Items ?? []

  if (episodes.isPending) return <div {...stylex.props(ep.skeleton)} />
  if (episodes.isError) return <Notice title="Couldn’t load episodes" />
  if (list.length === 0) return <Notice title="No episodes" />
  return (
    <AnimatePresence mode="popLayout">
      <EpisodeList
        key={shown}
        episodes={list}
        userId={userId}
        expanded={expanded}
        expandedSeason={expandedSeason}
        revealOnMount={revealOnMount}
        absoluteNumbers={absoluteNumbers}
      />
    </AnimatePresence>
  )
}

const styles = stylex.create({
  /** Above the background the grid's season names spread over what's behind them. */
  view: { alignSelf: 'flex-start', position: 'relative', zIndex: 1 },
  season: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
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
