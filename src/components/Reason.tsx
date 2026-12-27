import { Check, FileVideo, MagnifyingGlass, X } from '@phosphor-icons/react'
import * as stylex from '@stylexjs/stylex'
import { useEffect, useRef, useState } from 'react'
import { Button, Popover, PreviewTrigger } from 'react-aria-components'
import { timeAgo } from '@/lib/format'
import type { NamedSearch } from '@/lib/request-reasons'
import { focus } from '@/theme/focus'
import { overlay } from '@/theme/glass'
import { colors, radii, shadows, space } from '@/theme/tokens.stylex'

/**
 * Why something isn't downloading, with what the `searches` behind it found on hover, focus or
 * tap. It can sit inside a link.
 */
export function Reason({ text, searches }: { text: string; searches?: NamedSearch[] }) {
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
          aria-label={text}
          maxHeight={420}
          {...stylex.props(overlay.popover, styles.popover)}
        >
          {searches.map((s) => (
            <section key={s.name ?? ''} {...stylex.props(styles.search)}>
              <h3 {...stylex.props(styles.line, styles.heading)}>
                <MagnifyingGlass size={14} aria-hidden {...stylex.props(styles.icon)} />
                {[s.name, `Searched ${timeAgo(s.at)}`].filter(Boolean).join(' · ')}
              </h3>
              {s.releases.length === 0 && <p {...stylex.props(styles.none)}>No torrents found</p>}
              {s.releases.map((r, i) => (
                <div key={i}>
                  <p {...stylex.props(styles.line, styles.release)}>
                    <FileVideo size={14} aria-hidden {...stylex.props(styles.icon)} />
                    {r.title}
                  </p>
                  {r.rejections.length === 0 && (
                    <p {...stylex.props(styles.line)}>
                      <Check
                        size={14}
                        aria-hidden
                        {...stylex.props(styles.icon, styles.accepted)}
                      />
                      Accepted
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
    flexDirection: 'column',
    gap: space.lg,
    maxWidth: 'min(480px, calc(100vw - 24px))',
    overflowY: 'auto',
    padding: space.md,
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
  // In line with the text beside the icons.
  none: {
    paddingLeft: `calc(14px + ${space.sm})`,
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
