import * as stylex from '@stylexjs/stylex'
import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useStandings } from '@/arr/queries'
import { leading } from '@/arr/state'
import { titleHead } from '@/brand'
import { Card } from '@/components/Card'
import { Notice } from '@/components/Notice'
import { RequestGroups, RequestRow } from '@/components/RequestGroups'
import { Segmented } from '@/components/Segmented'
import { Select } from '@/components/Select'
import { Standing } from '@/components/Standing'
import { episodes as episodeCount } from '@/lib/format'
import { requestLink, titleLink } from '@/lib/item-link'
import { itemFor, queries } from '@/lib/queries'
import { useRequiredSession } from '@/lib/session'
import {
  byTitle,
  canViewAllRequests,
  MEDIA_TYPE_LABEL,
  titleKey,
  type RequestSort,
  type SeerrUser,
} from '@/seerr/api'
import { Gate } from '@/seerr/Gate'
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
  const standings = useStandings(shown)
  // Seerr hands requests back in the chosen order, which holds within each group.
  const entries = shown.flatMap((r) => {
    const title = titles.byKey.get(titleKey(r))
    const item = itemFor(library.data, r)
    const standing = standings?.(r, item !== undefined, r.seasons)
    if (!standing) return []
    const link = item?.Id ? titleLink(item.Id, title?.name) : requestLink(r)
    const name = title?.name ?? 'Unknown title'
    const group = leading(standing.counts) ?? 'absent'
    const content =
      group === 'here' ? (
        <Card
          link={link}
          image={{ url: title?.poster }}
          name={name}
          subtitle={
            r.type === 'tv' && standing.tracked ? episodeCount(standing.tracked) : title?.year
          }
        />
      ) : (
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
          {group !== 'downloading' ? (
            <Standing standing={standing} style={styles.standing} />
          ) : (
            r.type === 'tv' &&
            (standing.counts.here
              ? `${standing.counts.here} of ${episodeCount(standing.tracked)}`
              : episodeCount(standing.tracked))
          )}
        </RequestRow>
      )
    return { key: titleKey(r), group, content }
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
      ) : requests.data && standings && !titles.pending && !library.isPending ? (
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
