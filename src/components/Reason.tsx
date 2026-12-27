import * as stylex from '@stylexjs/stylex'
import { useState } from 'react'
import { Button, Popover, PreviewTrigger } from 'react-aria-components'
import { focus } from '@/theme/focus'
import { overlay } from '@/theme/glass'
import { colors, radii, shadows, space } from '@/theme/tokens.stylex'

/** A line whose `details`, if any, show on hover, focus or tap. It can sit inside a link. */
export function Reason({ text, details }: { text: string; details?: string }) {
  const [isOpen, setOpen] = useState(false)
  if (!details) return text
  return (
    // Keeps a click here from following the link around it.
    <span onClickCapture={(e) => e.preventDefault()}>
      <PreviewTrigger delay={150} isOpen={isOpen} onOpenChange={setOpen}>
        <Button onPress={() => setOpen(true)} {...stylex.props(focus.ring, styles.trigger)}>
          {text}
        </Button>
        <Popover aria-label={text} {...stylex.props(overlay.popover, styles.details)}>
          {details}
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
  details: {
    maxWidth: 'min(480px, calc(100vw - 24px))',
    paddingBlock: space.sm,
    paddingInline: space.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.bgElevated,
    boxShadow: shadows.popover,
    fontSize: 13,
    lineHeight: 1.5,
    color: colors.textMuted,
    whiteSpace: 'pre-line',
    outline: 'none',
  },
})
