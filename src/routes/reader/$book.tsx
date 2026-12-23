import * as stylex from '@stylexjs/stylex'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { AnimatePresence, motion as m } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { titleHead } from '@/brand'
import { Button } from '@/components/Button'
import { Notice } from '@/components/Notice'
import { Select } from '@/components/Select'
import { Gate } from '@/komga/Gate'
import * as komga from '@/komga/api'
import { invalidateProgress, komgaQueries, useKomga } from '@/komga/queries'
import { vanish } from '@/lib/motion'
import { requireSession } from '@/lib/session'
import { glass } from '@/theme/glass'
import { media } from '@/theme/media'
import { focus } from '@/theme/focus'
import { text } from '@/theme/text'
import { colors, fonts, radii, sizes, space } from '@/theme/tokens.stylex'

export const Route = createFileRoute('/reader/$book')({
  beforeLoad: requireSession,
  // The reader opens on the bookmark, which this browser may just have moved, so the book is
  // fetched afresh on every entry; without `gcTime: 0` the router would show the cached match
  // (and so the stale bookmark) while that fetch ran.
  gcTime: 0,
  loader: ({ context: { queryClient }, params }) =>
    queryClient.fetchQuery({ ...komgaQueries.book(params.book), staleTime: 0 }).catch(() => null),
  head: ({ loaderData }) =>
    titleHead(loaderData ? `${loaderData.title} · ${loaderData.seriesTitle}` : null),
  component: ReaderPage,
})

function ReaderPage() {
  const { book: id } = Route.useParams()
  const session = useKomga()
  const book = useQuery({ ...komgaQueries.book(id), enabled: session?.state === 'signedIn' })
  const series = useQuery({
    ...komgaQueries.seriesById(book.data?.seriesId ?? ''),
    enabled: session?.state === 'signedIn' && !!book.data,
  })
  const pages = useQuery({ ...komgaQueries.pages(id), enabled: session?.state === 'signedIn' })

  useEffect(() => () => void invalidateProgress(), [id])

  if (!session) return null
  if (session.state !== 'signedIn') return <Gate state={session.state} />
  if (book.isError || pages.isError || series.isError) {
    return (
      <div {...stylex.props(styles.root, styles.state)}>
        <Notice
          title="Couldn’t open this chapter"
          onRetry={() => {
            void book.refetch()
            void pages.refetch()
            void series.refetch()
          }}
        >
          <Link to="/read/manga" {...stylex.props(focus.ring, styles.stateLink)}>
            Back to manga
          </Link>
        </Notice>
      </div>
    )
  }
  if (!book.data || !pages.data || !series.data)
    return (
      <div {...stylex.props(styles.root, styles.state)}>
        <Notice title="Opening chapter…" />
      </div>
    )
  if (!pages.data.length)
    return (
      <div {...stylex.props(styles.root, styles.state)}>
        <Notice title="This chapter has no readable pages">
          <Link to="/read/manga/$series" params={{ series: book.data.seriesId }}>
            Back to series
          </Link>
        </Notice>
      </div>
    )
  return (
    <Reader key={id} book={book.data} direction={series.data.readingDirection} pages={pages.data} />
  )
}

interface ReaderProps {
  book: komga.Book
  direction: komga.ReadingDirection | null
  pages: komga.Page[]
}

type Mode = 'auto' | 'rtl' | 'ltr' | 'scroll'
function usePreference<T extends string>(key: string, fallback: T, values: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key) as T
      return values.includes(saved) ? saved : fallback
    } catch {
      return fallback
    }
  })
  return [
    value,
    (next: T) => {
      setValue(next)
      try {
        localStorage.setItem(key, next)
      } catch {
        /* Reading still works without storage. */
      }
    },
  ] as const
}

/**
 * Pages one at a time, fit to the screen, stepped with the arrow keys or by tapping either edge
 * (the back edge is on the right for right-to-left series, which is manga's default); vertical
 * and webtoon series scroll as one strip instead. The bookmark follows the page shown.
 */
function Reader({ book, direction, pages }: ReaderProps) {
  const navigate = useNavigate()
  const [mode, setMode] = usePreference<Mode>('manga.mode', 'auto', [
    'auto',
    'rtl',
    'ltr',
    'scroll',
  ])
  const [fit, setFit] = usePreference<'page' | 'width'>('manga.fit', 'page', ['page', 'width'])
  const strip =
    mode === 'scroll' || (mode === 'auto' && (direction === 'vertical' || direction === 'webtoon'))
  const rtl = mode === 'rtl' || (mode === 'auto' && direction !== 'ltr' && !strip)
  const count = pages.length
  const start = book.progress && !book.progress.completed ? book.progress.page : 1
  const [page, setPage] = useState(Math.min(Math.max(start, 1), count))
  const [chrome, setChrome] = useState(true)
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set())
  const [failed, setFailed] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [jump, setJump] = useState({ page })
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const lastSwipe = useRef(0)
  const stage = useRef<HTMLDivElement>(null)
  const next = useQuery(komgaQueries.nextBook(book.id))

  const progress = useMutation({
    mutationFn: (p: komga.Progress) => komga.setProgress(book.id, p),
    scope: { id: `manga-progress-${book.id}` },
    retry: 2,
    onSuccess: () => void invalidateProgress(),
  })
  const save = progress.mutate
  useEffect(() => {
    if (!loaded.has(page)) return
    let sent = false
    const flush = () => {
      if (sent) return
      sent = true
      save({ page, completed: !!book.progress?.completed || page === count })
    }
    const timer = setTimeout(flush, 500)
    const hidden = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', hidden)
      flush()
    }
  }, [page, count, save, loaded, book.progress?.completed])
  const onLoad = useCallback(
    (number: number) => setLoaded((old) => (old.has(number) ? old : new Set([...old, number]))),
    [],
  )

  const openNext = useCallback(() => {
    if (next.data) void navigate({ to: '/reader/$book', params: { book: next.data.id } })
  }, [next.data, navigate])
  // Stepping past the last page moves on to the next chapter.
  const step = useCallback(
    (delta: number) => {
      if (page + delta > count) return openNext()
      setPage(Math.min(Math.max(page + delta, 1), count))
    },
    [page, count, openNext],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest(
            'input, select, textarea, button:not([data-reader-zone]), [role="listbox"], [role="option"], [contenteditable="true"]',
          ))
      )
        return
      // Space activates a focused page zone; arrows still work after a pointer tap.
      if (e.key === ' ' && e.target instanceof HTMLElement && e.target.closest('button')) return
      if (e.key === 'Escape')
        void navigate({ to: '/read/manga/$series', params: { series: book.seriesId } })
      if (e.key.toLowerCase() === 'h') setChrome((c) => !c)
      if (strip) return
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
      const back = rtl ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === forward || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault()
        step(1)
      }
      if (e.key === back || e.key === 'PageUp') {
        e.preventDefault()
        step(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [strip, rtl, step, navigate, book.seriesId])

  // The neighbouring pages decode while this one is read, so a turn swaps in a ready bitmap.
  useEffect(() => {
    if (strip) return
    for (const n of [page + 1, page + 2, page - 1]) {
      if (n >= 1 && n <= count) new Image().src = komga.pageImage(book.id, n)
    }
  }, [strip, page, count, book.id])

  useEffect(() => {
    stage.current?.scrollTo(0, 0)
  }, [page])

  const atEnd = page === count

  return (
    <div {...stylex.props(styles.root)}>
      {strip ? (
        <Strip
          book={book}
          pages={pages}
          start={jump}
          onPage={setPage}
          onLoad={onLoad}
          onTap={() => setChrome((c) => !c)}
        />
      ) : (
        <div
          ref={stage}
          {...stylex.props(styles.stage, fit === 'width' && styles.widthStage)}
          onClickCapture={(e) => {
            if (performance.now() - lastSwipe.current < 400) {
              e.preventDefault()
              e.stopPropagation()
            }
          }}
          onTouchStart={(e) => {
            const t = e.touches[0]
            touchStart.current = { x: t.clientX, y: t.clientY }
          }}
          onTouchEnd={(e) => {
            const start = touchStart.current
            if (!start) return
            const t = e.changedTouches[0]
            const dx = t.clientX - start.x
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(t.clientY - start.y) * 1.5) {
              lastSwipe.current = performance.now()
              step(dx > 0 === rtl ? 1 : -1)
            }
            touchStart.current = null
          }}
        >
          <img
            key={`${page}-${attempt}`}
            src={komga.pageImage(book.id, page)}
            alt={`Page ${page}`}
            onLoad={() => onLoad(page)}
            onError={() => setFailed(page)}
            {...stylex.props(styles.pageImage, fit === 'width' && styles.widthImage)}
          />
          <button
            data-reader-zone
            type="button"
            aria-label={rtl ? 'Next page' : 'Previous page'}
            onClick={() => step(rtl ? 1 : -1)}
            {...stylex.props(focus.ring, styles.zone, styles.zoneLeft)}
          />
          <button
            data-reader-zone
            type="button"
            aria-label={chrome ? 'Hide controls' : 'Show controls'}
            onClick={() => setChrome((c) => !c)}
            {...stylex.props(focus.ring, styles.zone, styles.zoneCentre)}
          />
          <button
            data-reader-zone
            type="button"
            aria-label={rtl ? 'Previous page' : 'Next page'}
            onClick={() => step(rtl ? -1 : 1)}
            {...stylex.props(focus.ring, styles.zone, styles.zoneRight)}
          />
          <div {...stylex.props(media.progressTrack)}>
            <div
              {...stylex.props(media.progressBar)}
              style={{ width: `${(page / count) * 100}%` }}
            />
          </div>
        </div>
      )}

      {!strip && failed === page && (
        <div {...stylex.props(styles.imageError)}>
          <Notice
            title="Couldn’t load this page"
            onRetry={() => {
              setFailed(null)
              setAttempt((n) => n + 1)
            }}
          />
        </div>
      )}

      <AnimatePresence>
        {(chrome || atEnd) && (
          <m.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={vanish}
            {...stylex.props(glass.surface, styles.bar)}
          >
            <Link
              to="/read/manga/$series"
              params={{ series: book.seriesId }}
              aria-label="Back to series"
              {...stylex.props(focus.ring, styles.barButton)}
            >
              <ArrowLeft size={18} />
            </Link>
            <div {...stylex.props(styles.barTitle)}>
              <span {...stylex.props(text.ellipsis, styles.barSeries)}>{book.seriesTitle}</span>
              <span {...stylex.props(text.ellipsis, styles.barChapter)}>{book.title}</span>
            </div>
            <span {...stylex.props(styles.barCount)}>
              {page} / {count}
            </span>
            {atEnd && next.data && (
              <Button variant="primary" size="sm" onPress={openNext}>
                {rtl && <CaretLeft size={14} weight="bold" />}
                Next chapter
                {!rtl && <CaretRight size={14} weight="bold" />}
              </Button>
            )}
          </m.div>
        )}
      </AnimatePresence>
      {(chrome || atEnd || progress.isError) && (
        <div {...stylex.props(glass.surface, styles.controls)}>
          <div {...stylex.props(styles.settings)}>
            <Select
              aria-label="Reading mode"
              value={mode}
              onChange={(next) => {
                if (!strip) setJump({ page })
                setMode(next)
              }}
              options={[
                { key: 'auto', label: 'From series' },
                { key: 'rtl', label: 'Right to left' },
                { key: 'ltr', label: 'Left to right' },
                { key: 'scroll', label: 'Scroll' },
              ]}
            />
            {!strip && (
              <Select
                aria-label="Page fit"
                value={fit}
                onChange={setFit}
                options={[
                  { key: 'page', label: 'Fit page' },
                  { key: 'width', label: 'Fit width' },
                ]}
              />
            )}
            <span {...stylex.props(styles.hint)}>Tap the middle to hide · H for controls</span>
          </div>
          <label {...stylex.props(styles.scrubber)}>
            Page {page} of {count}
            <input
              aria-label="Page"
              type="range"
              min={1}
              max={count}
              value={page}
              dir={rtl ? 'rtl' : 'ltr'}
              onChange={(e) => {
                const n = Number(e.target.value)
                setPage(n)
                setJump({ page: n })
              }}
              {...stylex.props(styles.range)}
            />
          </label>
          {progress.isError && (
            <p role="alert">
              Bookmark couldn’t sync.{' '}
              <button
                type="button"
                onClick={() => {
                  if (progress.variables) save(progress.variables)
                }}
              >
                Retry
              </button>
            </p>
          )}
          {atEnd && !next.isPending && !next.isError && !next.data && <span>End of series</span>}
          {atEnd && next.isError && (
            <Button size="sm" onPress={() => void next.refetch()}>
              Retry next chapter
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

interface StripProps {
  book: komga.Book
  pages: komga.Page[]
  start: { page: number }
  onPage: (page: number) => void
  onLoad: (page: number) => void
  onTap: () => void
}

/** All pages stacked; the page most on screen is the bookmark. */
function Strip({ book, pages, start, onPage, onLoad, onTap }: StripProps) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    el.children[start.page - 1]?.scrollIntoView()
    // Ignore the scroll event from our own jump, including jumps clamped near the bottom.
    let scrollTop = el.scrollTop
    let frame = 0
    const track = () => {
      if (el.scrollTop === scrollTop) return
      scrollTop = el.scrollTop
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2
        const line = el.getBoundingClientRect().top + 1
        const current = bottom
          ? el.lastElementChild
          : Array.from(el.children).find((child) => child.getBoundingClientRect().bottom > line)
        if (current) onPage(Number((current as HTMLElement).dataset.page))
      })
    }
    el.addEventListener('scroll', track, { passive: true })
    window.addEventListener('resize', track)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('scroll', track)
      window.removeEventListener('resize', track)
    }
  }, [start, onPage, pages.length])

  return (
    <div ref={root} onClick={onTap} {...stylex.props(styles.strip)}>
      {pages.map((p) => (
        <PageImage key={p.number} bookId={book.id} page={p} onLoad={onLoad} />
      ))}
    </div>
  )
}

function PageImage({
  bookId,
  page: p,
  onLoad,
}: {
  bookId: string
  page: komga.Page
  onLoad: (page: number) => void
}) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  return (
    <div
      data-page={p.number}
      {...stylex.props(styles.stripImage)}
      style={
        p.width && p.height ? { aspectRatio: `${p.width} / ${p.height}` } : { minHeight: '100vh' }
      }
    >
      {failed ? (
        <Notice
          title={`Couldn’t load page ${p.number}`}
          onRetry={() => {
            setFailed(false)
            setAttempt((n) => n + 1)
          }}
        />
      ) : (
        <img
          key={attempt}
          src={komga.pageImage(bookId, p.number)}
          alt={`Page ${p.number}`}
          loading="lazy"
          onLoad={() => onLoad(p.number)}
          onError={() => setFailed(true)}
          {...stylex.props(styles.fullWidth)}
        />
      )}
    </div>
  )
}

/** Slim edge strips, not floating pills: the page keeps the room. */
const BAR_HEIGHT = '44px'

const styles = stylex.create({
  root: {
    position: 'fixed',
    inset: 0,
    backgroundColor: '#000',
    color: colors.text,
    fontFamily: fonts.sans,
    overflow: 'hidden',
  },
  state: {
    display: 'grid',
    placeItems: 'center',
  },
  stateLink: {
    fontSize: 14,
    color: colors.textMuted,
  },
  stage: {
    position: 'absolute',
    inset: 0,
  },
  widthStage: { overflowY: 'auto' },
  widthImage: { height: 'auto', minHeight: '100%', objectFit: 'contain' },
  fullWidth: { width: '100%' },
  controls: {
    position: 'absolute',
    bottom: 0,
    insetInline: 0,
    padding: space.md,
    paddingBottom: `max(${space.md}, env(safe-area-inset-bottom))`,
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
  },
  settings: { display: 'flex', gap: space.md, alignItems: 'center', flexWrap: 'wrap' },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    display: { default: 'inline', '@media (max-width: 720px)': 'none' },
  },
  scrubber: {
    display: 'flex',
    gap: space.md,
    alignItems: 'center',
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums',
  },
  range: { flex: 1, minWidth: 0, accentColor: colors.accent },
  imageError: {
    position: 'absolute',
    top: '35%',
    left: '15%',
    right: '15%',
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
  },
  pageImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    userSelect: 'none',
  },
  zone: {
    position: 'fixed',
    top: 0,
    bottom: 0,
    border: 'none',
    background: 'transparent',
    padding: 0,
    cursor: 'pointer',
    outline: 'none',
  },
  zoneLeft: { left: 0, width: '30%' },
  zoneCentre: { left: '30%', width: '40%', cursor: 'default' },
  zoneRight: { right: 0, width: '30%' },
  strip: {
    position: 'absolute',
    inset: 0,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  stripImage: {
    width: 'min(100%, 900px)',
    display: 'block',
    backgroundColor: colors.skeleton,
  },
  bar: {
    position: 'absolute',
    top: 0,
    insetInline: 0,
    display: 'flex',
    alignItems: 'center',
    gap: space.md,
    height: `calc(${BAR_HEIGHT} + env(safe-area-inset-top))`,
    paddingTop: 'env(safe-area-inset-top)',
    paddingInline: space.md,
  },
  barButton: {
    display: 'grid',
    placeItems: 'center',
    width: sizes.navControl,
    height: sizes.navControl,
    borderRadius: radii.full,
    color: colors.text,
    backgroundColor: { default: 'transparent', ':hover': colors.surfaceHover },
  },
  barTitle: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  barSeries: {
    fontSize: 11,
    color: colors.textMuted,
  },
  barChapter: {
    fontSize: 14,
    fontWeight: 600,
  },
  barCount: {
    marginInlineStart: 'auto',
    fontSize: 13,
    fontVariantNumeric: 'tabular-nums',
    color: colors.textMuted,
    whiteSpace: 'nowrap',
  },
})
