import * as stylex from '@stylexjs/stylex'
import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { seriesFor } from '@/arr/api'
import { arrQueries } from '@/arr/queries'
import { leading, movieStanding, settled, showStanding, tracked } from '@/arr/state'
import { titleHead } from '@/brand'
import { Card } from '@/components/Card'
import { Notice } from '@/components/Notice'
import { RequestGroups, RequestRow } from '@/components/RequestGroups'
import { Segmented } from '@/components/Segmented'
import { Select } from '@/components/Select'
import { Standing } from '@/components/Standing'
import { episodes as episodeCount } from '@/lib/format'
import { titleLink } from '@/lib/item-link'
import { queries } from '@/lib/queries'
import { requestReasonsQuery } from '@/lib/request-reasons'
import { useRequiredSession } from '@/lib/session'
import {
  byTitle,
  canViewAllRequests,
  titleKey,
  type RequestSort,
  type SeerrUser,
} from '@/seerr/api'
import { Gate } from '@/seerr/Gate'
import { MEDIA_TYPE_LABEL } from '@/seerr/labels'
import { seerrQueries, useSeerr } from '@/seerr/queries'
import { list } from '@/theme/list'
import { space } from '@/theme/tokens.stylex'

export const Route = createFileRoute('/_app/watch/requests')({
  validateSearch: (raw: Record<string, unknown>) => ({
    from: raw.from === 'me' ? ('me' as const) : undefined,
    sort: raw.sort === 'added' ? ('added' as const) : undefined,
  }),
  head: () => titleHead('Requests'),
  component: RequestsPage,
})

function RequestsPage() {
  const session = useSeerr()
  if (session === undefined) return null
  if (session.state !== 'signedIn') return <Gate state={session.state} />
  return <RequestList user={session.user} />
}

function RequestList({ user }: { user: SeerrUser }) {
  const { from, sort = 'modified' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const update = (next: { from?: 'me'; sort?: 'added' }) =>
    void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })
  const { userId } = useRequiredSession()
  const canViewAll = canViewAllRequests(user)
  const everyone = from !== 'me' && canViewAll
  const requests = useQuery({
    ...seerrQueries.requests(everyone ? undefined : user.id, sort),
    select: byTitle,
  })
  const shown = requests.data ?? []
  // Requests only carry ids; the names and posters behind them come from TMDB, through Seerr.
  const titles = useQueries({
    queries: shown.map((r) => seerrQueries.title(r.type, r.tmdbId)),
    combine: (results) => ({
      pending: results.some((t) => t.isPending),
      byKey: new Map(results.flatMap((t) => (t.data ? [[titleKey(t.data), t.data] as const] : []))),
    }),
  })
  // Checked as often as Sonarr and Radarr, so a film that just arrived opens to play.
  const library = useQuery({
    ...queries.titleIds(userId),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
  const series = useQuery(arrQueries.series())
  const movies = useQuery(arrQueries.movies())
  const sonarrQueue = useQuery(arrQueries.sonarrQueue())
  const radarrQueue = useQuery(arrQueries.radarrQueue())
  const searches = useQuery(requestReasonsQuery()).data ?? []
  const shows = shown.flatMap((r) => {
    const show = r.type === 'tv' && seriesFor(series.data, r)
    return show ? [show] : []
  })
  const episodes = useQueries({
    queries: shows.map((s) => arrQueries.episodes(s.id)),
    combine: (results) => ({
      pending: results.some((e) => e.isPending),
      bySeries: new Map(results.map((e, i) => [shows[i].id, e.data ?? []])),
    }),
  })
  const waiting = [titles, library, series, movies, sonarrQueue, radarrQueue, episodes].some((q) =>
    'pending' in q ? q.pending : q.isPending,
  )
  // Seerr hands requests back in the chosen order, which holds within each group.
  const entries = shown.map((r) => {
    const title = titles.byKey.get(titleKey(r))
    const item = library.data?.Items?.find(
      (i) =>
        i.Type === (r.type === 'tv' ? 'Series' : 'Movie') &&
        Number(i.ProviderIds?.Tmdb) === r.tmdbId,
    )
    const show = r.type === 'tv' ? seriesFor(shows, r) : undefined
    const movie = r.type === 'movie' && movies.data?.find((m) => m.tmdbId === r.tmdbId)
    const standing = settled(
      show
        ? showStanding(
            show,
            episodes.bySeries.get(show.id) ?? [],
            sonarrQueue.data ?? [],
            searches,
            r.seasons,
          )
        : movie
          ? movieStanding(movie, radarrQueue.data ?? [], searches)
          : undefined,
      item !== undefined,
      r.statuses,
    )
    const link = item?.Id
      ? titleLink(item.Id, title?.name)
      : ({
          to: '/watch/request/$type/$tmdbId',
          params: { type: r.type, tmdbId: r.tmdbId },
        } as const)
    const name = title?.name ?? 'Unknown title'
    return {
      key: titleKey(r),
      group: leading(standing.counts) ?? 'absent',
      card: (
        <Card
          link={link}
          image={{ url: title?.poster }}
          name={name}
          subtitle={show ? episodeCount(tracked(standing)) : title?.year}
        />
      ),
      row: (
        <RequestRow
          link={link}
          poster={title?.poster}
          name={name}
          meta={[
            everyone && r.requestedBy,
            MEDIA_TYPE_LABEL[r.type],
            title?.year,
            seasonList(r.seasons),
          ]
            .filter(Boolean)
            .join(' · ')}
          title={standing.downloads.map((d) => d.title).join('\n') || undefined}
        >
          <Standing standing={standing} style={styles.standing} />
        </RequestRow>
      ),
    }
  })
  const total = requests.data?.length

  return (
    <div {...stylex.props(list.page, styles.page)}>
      <header {...stylex.props(list.head)}>
        <h1 {...stylex.props(list.title)}>Requests</h1>
        {total !== undefined && <span {...stylex.props(list.faint)}>{total}</span>}
      </header>
      <div {...stylex.props(styles.toolbar)}>
        {canViewAll && (
          <Segmented
            label="Requested by"
            options={FROM_OPTIONS}
            selected={everyone ? 'everyone' : 'me'}
            onChange={(key) => update({ from: key === 'me' ? key : undefined })}
          />
        )}
        <Select
          label="Sort"
          aria-label="Sort by"
          value={sort}
          options={SORT_OPTIONS}
          onChange={(key) => update({ sort: key === 'added' ? key : undefined })}
        />
      </div>
      {requests.isError ? (
        <Notice
          title="Couldn’t load your requests"
          text="Seerr may be signed out or offline."
          onRetry={() => void requests.refetch()}
        />
      ) : total === 0 ? (
        <Notice
          title="Nothing requested yet"
          text="Search with / for something the library is missing and request it."
        />
      ) : requests.data && !waiting ? (
        <RequestGroups entries={entries} animateKey={`${everyone}/${sort}`} />
      ) : null}
    </div>
  )
}

const FROM_OPTIONS = [
  { key: 'everyone', label: 'All requests' },
  { key: 'me', label: 'Your requests' },
] as const

const SORT_OPTIONS: readonly { key: RequestSort; label: string }[] = [
  { key: 'modified', label: 'Recently updated' },
  { key: 'added', label: 'Recently requested' },
]

const seasonList = (seasons: number[]) =>
  seasons.length === 0
    ? null
    : seasons.length === 1
      ? `Season ${seasons[0]}`
      : `Seasons ${seasons.join(', ')}`

const styles = stylex.create({
  page: {
    maxWidth: 960,
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  standing: {
    alignItems: { default: 'flex-end', '@media (max-width: 720px)': 'flex-start' },
  },
})
