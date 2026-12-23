import * as stylex from '@stylexjs/stylex'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { titleHead } from '@/brand'
import { Rail } from '@/components/Rail'
import { Notice } from '@/components/Notice'
import { ChapterCard } from '@/komga/ChapterCard'
import { SeriesCard, SERIES_W } from '@/komga/SeriesCard'
import { komgaQueries } from '@/komga/queries'
import { sizes, space } from '@/theme/tokens.stylex'
import { focus } from '@/theme/focus'
import { playPill } from '@/theme/media'

export const Route = createFileRoute('/_app/read/')({
  head: () => titleHead('Read'),
  component: ReadHome,
})

function ReadHome() {
  const inProgress = useQuery(komgaQueries.inProgress())
  const onDeck = useQuery(komgaQueries.onDeck())
  const latest = useQuery(komgaQueries.latestSeries())
  return (
    <div {...stylex.props(styles.page)}>
      <header {...stylex.props(styles.heading)}>
        <h1>Your reading corner</h1>
        <Link to="/read/requests" {...stylex.props(focus.ring, playPill.base, playPill.secondary)}>
          Find manga
        </Link>
      </header>
      {latest.isPending && <Notice title="Opening your library…" />}
      {(latest.isError || inProgress.isError || onDeck.isError) && (
        <Notice
          title="Couldn’t load part of your library"
          onRetry={() => {
            void latest.refetch()
            void inProgress.refetch()
            void onDeck.refetch()
          }}
        />
      )}
      {latest.data?.length === 0 && (
        <Notice
          title="A fresh page"
          text="Find a manga in Requests. Its chapters will appear here as they download."
        />
      )}
      {inProgress.data && inProgress.data.length > 0 && (
        <Rail title="Continue reading">
          {inProgress.data.map((book) => (
            <ChapterCard key={book.id} book={book} width={SERIES_W} />
          ))}
        </Rail>
      )}
      {onDeck.data && onDeck.data.length > 0 && (
        <Rail title="Up next">
          {onDeck.data.map((book) => (
            <ChapterCard key={book.id} book={book} width={SERIES_W} />
          ))}
        </Rail>
      )}
      {latest.data && latest.data.length > 0 && (
        <Rail title="Recently added" link={{ to: '/read/manga' }}>
          {latest.data.map((s) => (
            <SeriesCard key={s.id} series={s} width={SERIES_W} />
          ))}
        </Rail>
      )}
    </div>
  )
}

const styles = stylex.create({
  page: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxl,
    width: '100%',
    maxWidth: sizes.maxContent,
    marginInline: 'auto',
    paddingTop: `calc(${sizes.navHeight} + ${space.lg})`,
    paddingBottom: space.xxxl,
  },
  heading: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    flexWrap: 'wrap',
    paddingInline: sizes.pageGutter,
    fontSize: 16,
  },
})
