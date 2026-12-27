import { Check, X } from '@phosphor-icons/react'
import * as stylex from '@stylexjs/stylex'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Button, Popover, PreviewTrigger } from 'react-aria-components'
import { timeAgo } from '@/lib/format'
import type { Search } from '@/lib/request-reasons'
import { focus } from '@/theme/focus'
import { overlay } from '@/theme/glass'
import { colors, radii, shadows, space } from '@/theme/tokens.stylex'

/** What a show's search was for: `Season 2`, or `S02E05 (17)` with the absolute number. */
function searchName({ seasonNumber, episodeNumber, absoluteEpisodeNumber }: Search) {
  if (seasonNumber === undefined) return undefined
  if (typeof episodeNumber !== 'number') return `Season ${seasonNumber}`
  const [season, episode] = [seasonNumber, episodeNumber].map((n) => `${n}`.padStart(2, '0'))
  return `S${season}E${episode}${absoluteEpisodeNumber ? ` (${absoluteEpisodeNumber})` : ''}`
}

/**
 * Where something stands, with what the `searches` behind it found on hover, focus or tap. It can
 * sit inside a link. The list opens below `anchor`, by default the text itself.
 */
export function Reason({
  text,
  searches,
  anchor,
}: {
  text: string
  searches?: Search[]
  anchor?: RefObject<HTMLElement | null>
}) {
  const [isOpen, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLElement>(null)
  // PreviewTrigger closes on blur, which a tap on blank space doesn't cause in iOS Safari.
  useEffect(() => {
    if (!isOpen) return
    const onPointerDown = (e: PointerEvent) => {
      const inside = [trigger, popover].some((ref) => ref.current?.contains(e.target as Node))
      if (!inside) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [isOpen])
  if (!searches) return text
  return (
    // Keeps a click here from following the link around it.
    <span onClickCapture={(e) => e.preventDefault()}>
      <PreviewTrigger delay={150} isOpen={isOpen} onOpenChange={setOpen}>
        <Button
          ref={trigger}
          onPress={(e) => setOpen((open) => e.pointerType !== 'touch' || !open)}
          {...stylex.props(focus.ring, styles.trigger)}
        >
          {text}
        </Button>
        <Popover
          ref={popover}
          triggerRef={anchor ?? trigger}
          aria-label={text}
          maxHeight={420}
          {...stylex.props(overlay.popover, styles.popover)}
        >
          {/* Focusable so that Tab moves here and the arrow keys scroll it. */}
          <div
            tabIndex={0}
            role="group"
            aria-label={text}
            {...stylex.props(focus.ring, styles.list)}
          >
            {searches.map((s) => (
              <section key={searchName(s)} {...stylex.props(styles.search)}>
                <h3 {...stylex.props(styles.heading)}>
                  {[searchName(s), `Searched ${timeAgo(s.at)}`].filter(Boolean).join(' · ')}
                </h3>
                {s.releases.length === 0 && <p>No torrents found</p>}
                {s.releases.map((r, i) => (
                  <div key={i}>
                    <p {...stylex.props(styles.release)}>{r.title}</p>
                    {r.rejections.length === 0 && (
                      <p {...stylex.props(styles.line)}>
                        <Check
                          size={14}
                          aria-hidden
                          {...stylex.props(styles.icon, styles.accepted)}
                        />
                        {r.downloading ? 'Accepted, downloading' : 'Accepted'}
                      </p>
                    )}
                    {r.rejections.map((message) => (
                      <p key={message} {...stylex.props(styles.line)}>
                        <X size={14} aria-hidden {...stylex.props(styles.icon, styles.rejected)} />
                        {message}
                      </p>
                    ))}
                  </div>
                ))}
              </section>
            ))}
          </div>
        </Popover>
      </PreviewTrigger>
    </span>
  )
}

const styles = stylex.create({
  trigger: {
    font: 'inherit',
    color: { default: 'inherit', ':hover': colors.text },
    textDecorationLine: 'underline',
    textDecorationStyle: 'dotted',
    textUnderlineOffset: 3,
    cursor: 'help',
    borderRadius: radii.xs,
  },
  popover: {
    display: 'flex',
    maxWidth: 'min(480px, calc(100vw - 24px))',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.bgElevated,
    boxShadow: shadows.popover,
    fontSize: 13,
    lineHeight: 1.5,
    color: colors.textMuted,
    outline: 'none',
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
    flexGrow: 1,
    minWidth: 0,
    overflowY: 'auto',
    padding: space.md,
    borderRadius: 'inherit',
  },
  search: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
  },
  line: {
    display: 'flex',
    gap: space.sm,
  },
  // Centred on the first line of text, which may wrap.
  icon: {
    flexShrink: 0,
    marginTop: 3,
  },
  accepted: {
    color: colors.success,
  },
  rejected: {
    color: colors.danger,
  },
  heading: {
    fontSize: 13,
    fontWeight: 500,
    color: colors.textFaint,
  },
  release: {
    color: colors.text,
    overflowWrap: 'anywhere',
  },
})
