import * as stylex from '@stylexjs/stylex'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { motion as m } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { titleHead } from '@/brand'
import { Notice } from '@/components/Notice'
import { TextField } from '@/components/TextField'
import { SeriesCard } from '@/komga/SeriesCard'
import { komgaQueries } from '@/komga/queries'
import { stagger } from '@/lib/motion'
import { list } from '@/theme/list'
import { sizes, space } from '@/theme/tokens.stylex'

// Literal rather than SeriesCard's SERIES_W: StyleX only compiles values it can see.
const POSTER_W = 150

export const Route = createFileRoute('/_app/read/manga')({
  head: () => titleHead('Manga'),
  component: MangaPage,
})

function MangaPage() {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])
  const series = useInfiniteQuery(komgaQueries.series())
  const search = useQuery({ ...komgaQueries.searchSeries(query), enabled: !!query })
  const result = query ? search : series
  const items = query ? (search.data ?? []) : (series.data?.pages.flatMap((p) => p.items) ?? [])
  const total = query ? search.data?.length : series.data?.pages[0]?.total

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = series
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage || query) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, query])

  return (
    <div {...stylex.props(list.page, styles.page)}>
      <header {...stylex.props(list.head)}>
        <h1 {...stylex.props(list.title)}>Library</h1>
        {total !== undefined && <span {...stylex.props(list.faint)}>{total}</span>}
      </header>
      <TextField
        label="Search your library"
        placeholder="Title, author…"
        value={input}
        onChange={setInput}
      />
      {result.isError ? (
        <Notice title="Couldn’t load the library" onRetry={() => void result.refetch()} />
      ) : result.isPending ? (
        <Notice title="Loading your library…" />
      ) : items.length === 0 ? (
        <Notice
          title={query ? 'No matching manga' : 'Nothing here yet'}
          text={
            query
              ? 'Try a different title or author.'
              : 'Find a title in Requests to add it to your library.'
          }
        />
      ) : (
        <m.div
          initial="hidden"
          animate="show"
          variants={stagger(0.015)}
          {...stylex.props(styles.grid)}
        >
          {items.map((s) => (
            <SeriesCard key={s.id} series={s} />
          ))}
        </m.div>
      )}
      <div ref={sentinel} />
    </div>
  )
}

const styles = stylex.create({
  page: {
    maxWidth: sizes.maxContent,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fill, minmax(${POSTER_W}px, 1fr))`,
    gap: space.lg,
  },
})
