import * as stylex from '@stylexjs/stylex'
import { CaretLeft, CaretRight, Check, ListBullets, SquaresFour } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { EPISODE_PAGE_SIZE, episodeRangeStart, type NumberedEpisode } from '@/lib/episode-numbering'
import { itemLink } from '@/lib/item-link'
import type { ItemSearch } from '@/routes/_app/watch/$title'
import { focus } from '@/theme/focus'
import { colors, radii, space } from '@/theme/tokens.stylex'
import { Button } from './Button'
import { EpisodeList } from './EpisodeList'
import { Select } from './Select'

/** Bounded lists even for thousand-episode shows; navigation lives in the URL. */
export function EpisodeBrowser({
  episodes,
  userId,
  absolute,
  search,
  onNavigate,
}: {
  episodes: NumberedEpisode[]
  userId: string
  absolute: boolean
  search: ItemSearch
  onNavigate: (search: ItemSearch) => void
}) {
  const [jump, setJump] = useState('')
  const [error, setError] = useState('')
  const [initial] = useState(
    episodes.find((e) => e.item.LocationType !== 'Virtual' && !e.item.UserData?.Played)?.number ??
      episodes[0]?.number ??
      1,
  )
  const target = episodes.find(
    (e) => e.item.IndexNumber === search.episode && e.item.ParentIndexNumber === search.season,
  )
  const starts = [...new Set(episodes.map((e) => episodeRangeStart(e.number)))]
  const requested = episodeRangeStart(target?.number ?? search.start ?? initial)
  const start = starts.includes(requested) ? requested : starts[0]
  const index = starts.indexOf(start)
  const last = episodes.at(-1)?.number ?? 0
  const shown = episodes.filter((e) => e.number >= start && e.number < start + EPISODE_PAGE_SIZE)
  const controls = absolute || starts.length > 1
  const grid = search.view === 'grid'
  const pageSearch = {
    browse: search.browse,
    start: controls ? start : undefined,
    view: search.view,
  }
  const changeRange = (start: number) => {
    setError('')
    onNavigate({ ...pageSearch, season: absolute ? undefined : search.season, start })
  }

  return (
    <div {...stylex.props(styles.root)}>
      {controls && (
        <>
          <div {...stylex.props(styles.toolbar)}>
            <div {...stylex.props(styles.group)}>
              <Select
                aria-label="Episode range"
                label="Episodes"
                value={start}
                options={starts.map((n) => ({
                  key: n,
                  label: `${n}–${Math.min(n + EPISODE_PAGE_SIZE - 1, last)}`,
                }))}
                onChange={changeRange}
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label="Previous episode range"
                isDisabled={index <= 0}
                onPress={() => changeRange(starts[index - 1])}
              >
                <CaretLeft size={16} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Next episode range"
                isDisabled={index >= starts.length - 1}
                onPress={() => changeRange(starts[index + 1])}
              >
                <CaretRight size={16} />
              </Button>
            </div>
            <form
              {...stylex.props(styles.group)}
              onSubmit={(event) => {
                event.preventDefault()
                const number = Number(jump)
                const found = episodes.find(
                  (e) =>
                    e.number === number &&
                    e.item.LocationType !== 'Virtual' &&
                    (absolute || e.item.ParentIndexNumber === search.season),
                )
                if (!Number.isInteger(number) || number < 1) {
                  setError('Enter a positive episode number.')
                } else if (!found) {
                  setError(`Episode ${number} is not in your library.`)
                } else {
                  setError('')
                  onNavigate({
                    ...pageSearch,
                    start: episodeRangeStart(number),
                    season: found.item.ParentIndexNumber ?? undefined,
                    episode: found.item.IndexNumber ?? undefined,
                  })
                }
              }}
            >
              <input
                aria-label={absolute ? 'Jump to episode number' : 'Jump to episode in this season'}
                aria-invalid={!!error}
                aria-describedby={error ? 'episode-jump-error' : undefined}
                type="text"
                inputMode="numeric"
                placeholder="Episode #"
                value={jump}
                onChange={(e) => {
                  setJump(e.target.value)
                  setError('')
                }}
                {...stylex.props(focus.ring, styles.input)}
              />
              <Button type="submit" size="sm">
                Go
              </Button>
            </form>
            <div role="group" aria-label="Episode view" {...stylex.props(styles.group)}>
              <Button
                size="sm"
                variant={grid ? 'ghost' : 'secondary'}
                aria-pressed={!grid}
                onPress={() => onNavigate({ ...search, view: undefined })}
              >
                <ListBullets size={16} /> List
              </Button>
              <Button
                size="sm"
                variant={grid ? 'secondary' : 'ghost'}
                aria-pressed={grid}
                onPress={() => onNavigate({ ...search, view: 'grid' })}
              >
                <SquaresFour size={16} /> Grid
              </Button>
            </div>
          </div>
          {error && (
            <p id="episode-jump-error" role="alert" {...stylex.props(styles.note)}>
              {error}
            </p>
          )}
          {absolute && (
            <p {...stylex.props(styles.note)}>
              Series-wide numbers · Only episodes in your library are shown.
            </p>
          )}
        </>
      )}
      {grid && (
        <ol aria-label="Episode grid" {...stylex.props(styles.grid)}>
          {shown.map(({ item, number }) => {
            const selected = item.Id === target?.item.Id
            const link = itemLink(item)
            const played = item.UserData?.Played
            const progress = item.UserData?.PlayedPercentage ?? 0
            const special = item.ParentIndexNumber === 0
            const missing = item.LocationType === 'Virtual'
            const label = `${special ? `Special ${item.IndexNumber}` : `Episode ${number}`}: ${item.Name ?? ''} · S${item.ParentIndexNumber} E${item.IndexNumber}${missing ? ' · Not in library' : played ? ' · Watched' : progress > 0 ? ' · In progress' : ''}`
            return (
              <li key={item.Id}>
                <Link
                  {...link}
                  search={{
                    ...pageSearch,
                    ...(selected ? { season: link.search.season } : link.search),
                  }}
                  replace
                  resetScroll={false}
                  aria-label={label}
                  aria-expanded={selected}
                  title={label}
                  {...stylex.props(
                    focus.ring,
                    styles.tile,
                    played && styles.watched,
                    missing && styles.missing,
                    selected && styles.selected,
                  )}
                >
                  {special ? `SP${item.IndexNumber}` : number}
                  {played && <Check size={10} aria-hidden {...stylex.props(styles.check)} />}
                  {!played && progress > 0 && (
                    <span
                      aria-hidden
                      {...stylex.props(styles.progress)}
                      style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                    />
                  )}
                </Link>
              </li>
            )
          })}
        </ol>
      )}
      {!grid || target ? (
        <EpisodeList
          key={`${start}:${search.view ?? 'list'}`}
          episodes={(grid && target ? [target] : shown).map((e) => e.item)}
          userId={userId}
          expanded={search.episode}
          expandedSeason={search.season}
          absoluteNumbers={
            absolute ? new Map(shown.map((e) => [e.item.Id ?? '', e.number])) : undefined
          }
          search={pageSearch}
        />
      ) : (
        <p {...stylex.props(styles.note)}>Select an episode for details.</p>
      )}
    </div>
  )
}

const styles = stylex.create({
  root: { display: 'flex', flexDirection: 'column', gap: space.sm },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  group: { display: 'flex', alignItems: 'center', gap: space.xs },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(44px, 1fr))',
    gap: space.xs,
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  tile: {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    minHeight: 44,
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.sm,
    backgroundColor: { default: colors.bgElevated, ':hover': colors.surfaceHover },
    color: colors.text,
    fontSize: 13,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    textDecoration: 'none',
  },
  watched: { color: colors.textMuted },
  missing: { borderStyle: 'dashed', color: colors.textMuted },
  selected: { borderColor: colors.focusRing, backgroundColor: colors.surfaceHover },
  check: { position: 'absolute', top: 3, right: 3 },
  progress: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 3,
    backgroundColor: colors.progress,
  },
  input: {
    width: 108,
    height: 32,
    paddingInline: space.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 13,
  },
  note: { color: colors.textMuted, fontSize: 13 },
})
