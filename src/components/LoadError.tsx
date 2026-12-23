import * as stylex from '@stylexjs/stylex'
import { useRouter } from '@tanstack/react-router'
import { sizes } from '@/theme/tokens.stylex'
import { Notice } from './Notice'

/** Shown in place of a page whose data failed to load. */
export function LoadError() {
  const router = useRouter()
  return (
    <div {...stylex.props(styles.root)}>
      <Notice
        title="Couldn’t load this page"
        text="Check that the server is reachable, then try again."
        onRetry={() => void router.invalidate()}
      />
    </div>
  )
}

const styles = stylex.create({
  root: { paddingTop: sizes.navHeight },
})
