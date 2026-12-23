import * as stylex from '@stylexjs/stylex'
import { useRouter } from '@tanstack/react-router'
import { Notice } from './Notice'

/** What a page shows when it fails to load or render, in place of the router's own error dump. */
export function RouteError() {
  const router = useRouter()
  return (
    <div {...stylex.props(styles.root)}>
      <Notice
        title="Couldn’t load this page"
        text="The server may be down, or you may be offline."
        onRetry={() => void router.invalidate()}
      />
    </div>
  )
}

const styles = stylex.create({
  root: {
    minHeight: '100dvh',
    display: 'grid',
    placeItems: 'center',
  },
})
