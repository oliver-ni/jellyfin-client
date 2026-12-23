import * as stylex from '@stylexjs/stylex'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { EPISODE_PAGE_SIZE, episodeRangeStart, type NumberedEpisode } from '@/lib/episode-numbering'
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
  const pageSearch = { browse: search.browse, start: controls ? start : undefined }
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
      <EpisodeList
        key={start}
        episodes={shown.map((e) => e.item)}
        userId={userId}
        expanded={search.episode}
        expandedSeason={search.season}
        absoluteNumbers={
          absolute ? new Map(shown.map((e) => [e.item.Id ?? '', e.number])) : undefined
        }
        search={pageSearch}
      />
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
