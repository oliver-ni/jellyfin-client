import * as stylex from '@stylexjs/stylex'
import { useQuery } from '@tanstack/react-query'
import { FileVideo } from '@phosphor-icons/react'
import { Dialog, DialogTrigger, Popover } from 'react-aria-components'
import type { BaseItemDto } from '@/api/gen/types.gen'
import { seriesFor, type Series } from '@/arr/api'
import { arrQueries, useAbsoluteNumbers } from '@/arr/queries'
import { movieSource, type Source } from '@/arr/sources'
import { useSeerr } from '@/seerr/queries'
import { overlay } from '@/theme/glass'
import { colors, radii, shadows, space } from '@/theme/tokens.stylex'
import { MediaIconButton } from './IconButton'

/** Opens where a film's file or each of a show's came from; nothing without files. */
export function SourcesButton({ item }: { item: BaseItemDto }) {
  const on = useSeerr()?.state === 'signedIn'
  const tmdbId = Number(item.ProviderIds?.Tmdb)
  const tvdbId = Number(item.ProviderIds?.Tvdb) || undefined
  const shows = useQuery({ ...arrQueries.series(), enabled: on && item.Type === 'Series' })
  const movies = useQuery({ ...arrQueries.movies(), enabled: on && item.Type === 'Movie' })
  const show = on && item.Type === 'Series' && seriesFor(shows.data, { tvdbId, tmdbId })
  const movie = on && item.Type === 'Movie' && movies.data?.find((m) => m.tmdbId === tmdbId)
  const film = movie && movieSource(movie)
  if (!film && !(show && show.statistics?.episodeFileCount)) return null

  return (
    <DialogTrigger>
      <MediaIconButton aria-label="Source">
        <FileVideo size={18} />
      </MediaIconButton>
      <Popover
        placement="bottom start"
        offset={8}
        maxHeight={440}
        {...stylex.props(overlay.popover, styles.popover)}
      >
        <Dialog aria-label="Source" {...stylex.props(styles.dialog)}>
          {film ? <Row source={film} /> : show && <ShowSources show={show} />}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

function ShowSources({ show }: { show: Series }) {
  const seasons = useQuery(arrQueries.sources(show.id))
  const absolute = useAbsoluteNumbers(show.tvdbId)
  if (seasons.isError) return <p>Couldn’t load the sources</p>
  if (!seasons.data) return <p>Loading…</p>
  return seasons.data.map(({ season, episodes }) => (
    <section key={season} {...stylex.props(styles.season)}>
      <h3 {...stylex.props(styles.heading)}>{season ? `Season ${season}` : 'Specials'}</h3>
      {episodes.map(({ episode, ...source }) => (
        <Row
          key={episode.id}
          number={absolute?.get(String(episode.tvdbId)) ?? episode.episodeNumber}
          source={source}
        />
      ))}
    </section>
  ))
}

function Row({ number, source }: { number?: number; source: Source }) {
  return (
    <div {...stylex.props(styles.row)}>
      {number !== undefined && <span {...stylex.props(styles.number)}>{number}</span>}
      <div {...stylex.props(styles.file)}>
        <p {...stylex.props(styles.name)}>{source.name}</p>
        <p>{[source.quality, source.group].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  )
}

const styles = stylex.create({
  popover: {
    maxWidth: 'min(560px, calc(100vw - 32px))',
    overflowY: 'auto',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.borderStrong,
    borderRadius: radii.lg,
    backgroundColor: colors.bgElevated,
    boxShadow: shadows.popover,
  },
  dialog: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
    padding: space.md,
    fontSize: 13,
    lineHeight: 1.5,
    color: colors.textMuted,
    outline: 'none',
  },
  season: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
  },
  heading: {
    fontSize: 13,
    fontWeight: 500,
    color: colors.textFaint,
  },
  row: {
    display: 'flex',
    gap: space.md,
  },
  number: {
    flexShrink: 0,
    minWidth: 18,
    color: colors.textFaint,
    fontVariantNumeric: 'tabular-nums',
  },
  file: {
    minWidth: 0,
    overflowWrap: 'anywhere',
  },
  name: {
    color: colors.text,
  },
})
