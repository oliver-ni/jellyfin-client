import * as stylex from '@stylexjs/stylex'
import { useQuery } from '@tanstack/react-query'
import { Navigate, createFileRoute, notFound } from '@tanstack/react-router'
import { motion as m } from 'motion/react'
import { useState } from 'react'
import { useStandings } from '@/arr/queries'
import { open } from '@/arr/state'
import { titleHead } from '@/brand'
import { DetailHero } from '@/components/DetailHero'
import { DownloadsButton } from '@/components/Downloads'
import { Notice } from '@/components/Notice'
import { SeasonTabs } from '@/components/SeasonTabs'
import { titleLink } from '@/lib/item-link'
import { fadeUp, stagger } from '@/lib/motion'
import { itemFor, queries } from '@/lib/queries'
import { defaultSeason, seasonEntries } from '@/lib/seasons'
import { useRequiredSession } from '@/lib/session'
import * as seerr from '@/seerr/api'
import { Ask } from '@/seerr/Ask'
import { Gate } from '@/seerr/Gate'
import { MissingSeason } from '@/seerr/MissingSeason'
import { Standing } from '@/components/Standing'
import { seerrQueries, useSeerr } from '@/seerr/queries'
import { detail } from '@/theme/detail'
import { space } from '@/theme/tokens.stylex'

/**
 * A film or series the library lacks, as TMDB lists it. A title Jellyfin has sends the visitor
 * on to its page there.
 */
export const Route = createFileRoute('/_app/watch/request/$type/$tmdbId')({
  params: {
    parse: ({ type, tmdbId }): { type: seerr.MediaType; tmdbId: number } => {
      const id = Number(tmdbId)
      if ((type !== 'movie' && type !== 'tv') || !Number.isInteger(id)) throw notFound()
      return { type, tmdbId: id }
    },
    stringify: ({ type, tmdbId }) => ({ type, tmdbId: String(tmdbId) }),
  },
  // Lands on the hero rather than a skeleton when this browser already holds a Seerr session.
  loader: ({ context: { queryClient }, params }) =>
    queryClient.getQueryData(seerrQueries.me().queryKey)
      ? queryClient
          .ensureQueryData(seerrQueries.title(params.type, params.tmdbId))
          .catch(() => null)
      : null,
  head: ({ loaderData }) => titleHead(loaderData?.name),
  component: RequestPage,
})

function RequestPage() {
  const { type, tmdbId } = Route.useParams()
  const session = useSeerr()
  const title = useQuery({
    ...seerrQueries.title(type, tmdbId),
    enabled: session?.state === 'signedIn',
    refetchInterval: 15_000,
  })
  const standings = useStandings(title.data ? [title.data] : [])
  // Something of it on disk means the page to play it on is about to exist.
  const arrived =
    title.data?.requests.some((r) => r.status === 'approved') &&
    !!standings?.(title.data, false).counts.here
  const library = useQuery({
    ...queries.titleIds(useRequiredSession().userId),
    refetchInterval: arrived && 5_000,
  })

  if (session === undefined) return <div {...stylex.props(detail.heroSkeleton)} />
  if (session.state !== 'signedIn') return <Gate state={session.state} />
  if (title.isError) {
    return (
      <div {...stylex.props(detail.state)}>
        <Notice
          title="Couldn’t load this title"
          text="Seerr may be signed out or offline."
          onRetry={() => void title.refetch()}
        />
      </div>
    )
  }
  if (!title.data) return <div {...stylex.props(detail.heroSkeleton)} />
  const t = title.data
  const item = itemFor(library.data, { type, tmdbId })
  if (item?.Id) return <Navigate {...titleLink(item.Id, t.name)} replace />

  return (
    <article key={`${type}/${tmdbId}`} {...stylex.props(detail.page)}>
      <DetailHero
        backdrop={t.backdrop ? { url: t.backdrop } : null}
        tile={t.poster ? { url: t.poster } : null}
        title={t.name}
        tagline={t.tagline}
        meta={[
          seerr.MEDIA_TYPE_LABEL[t.type],
          t.year,
          t.type === 'movie'
            ? t.runtimeMinutes && `${t.runtimeMinutes} min`
            : `${t.seasons.length} ${t.seasons.length === 1 ? 'season' : 'seasons'}`,
        ]}
        rating={t.rating}
        genres={t.genres}
      >
        <HeroAction title={t} />
        {t.type === 'tv' && <DownloadsButton show={t} />}
      </DetailHero>

      <m.div
        initial="hidden"
        animate="show"
        variants={stagger(0.03, 0.1)}
        {...stylex.props(detail.body, styles.body)}
      >
        {t.overview && (
          <m.p variants={fadeUp} {...stylex.props(detail.overview)}>
            {t.overview}
          </m.p>
        )}
        {t.type === 'tv' && (
          <m.section variants={fadeUp}>
            <Seasons title={t} />
          </m.section>
        )}
      </m.div>
    </article>
  )
}

/**
 * The title-level action: a film's request or its state; for a series, one request covering
 * every open season, which each season's tab also offers on its own.
 */
function HeroAction({ title }: { title: seerr.MovieDetails | seerr.TvDetails }) {
  const standings = useStandings([title])
  if (!standings) return null
  if (title.type === 'movie') {
    const film = standings(title, false)
    return open(film) ? <Ask title={title} size="lg" /> : <Standing standing={film} size="lg" />
  }
  const asking = title.seasons
    .map((s) => s.number)
    .filter((n) => open(standings(title, false, [n])))
  if (asking.length === 0) return null
  return (
    <Ask title={title} seasons={asking} size="lg">
      {asking.length > 1
        ? `Request all ${asking.length} seasons`
        : title.seasons.length > 1
          ? `Request season ${asking[0]}`
          : 'Request'}
    </Ask>
  )
}

/** Every season as a tab, each with where it stands and a request where one is left to make. */
function Seasons({ title }: { title: seerr.TvDetails }) {
  const entries = seasonEntries([], title, useStandings([title]))
  const [selected, setSelected] = useState<number>()
  const active = defaultSeason(entries, selected)
  if (!active) return null
  return (
    <SeasonTabs entries={entries} selected={active} onSelect={setSelected}>
      {(entry) => <MissingSeason title={title} entry={entry} />}
    </SeasonTabs>
  )
}

const styles = stylex.create({
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxl,
  },
})
