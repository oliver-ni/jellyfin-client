import * as stylex from '@stylexjs/stylex'
import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/Button'
import { Notice } from '@/components/Notice'
import { detail } from '@/theme/detail'
import { focus } from '@/theme/focus'
import { colors } from '@/theme/tokens.stylex'
import { logout as komgaLogout } from './api'
import { currentAccount, hasPendingLogin, LOGIN_URL, startLogin } from './auth'

/**
 * Reuse the identity-provider login in this tab. A failed return stops here, never in a loop.
 */
export function Gate({ state }: { state: 'unavailable' | 'signedOut' | 'accountMismatch' }) {
  const signIn = useMutation({
    mutationFn: async () => {
      const account = currentAccount()
      if (state === 'accountMismatch') await komgaLogout()
      if (currentAccount() !== account)
        throw new Error('The app account changed. Reload to continue.')
      startLogin()
    },
  })
  const attempted = useRef(false)
  const { mutate } = signIn
  useEffect(() => {
    if (
      state !== 'signedOut' ||
      !LOGIN_URL ||
      hasPendingLogin() ||
      location.pathname === '/read/auth' ||
      attempted.current
    )
      return
    attempted.current = true
    mutate()
  }, [state, mutate])
  const failed =
    (hasPendingLogin() || location.pathname === '/read/auth') &&
    !signIn.isPending &&
    !signIn.isSuccess
  return (
    <div {...stylex.props(detail.state)}>
      {state === 'unavailable' ? (
        <Notice
          title="Manga isn’t available"
          text="The manga server can’t be reached right now."
          onRetry={() => location.reload()}
        />
      ) : state === 'accountMismatch' ? (
        <Notice
          title="Manga account didn’t change"
          text="Sign in with your current manga account, then try again. The previous account’s library hasn’t been opened."
        >
          <Button onPress={() => mutate()} isPending={signIn.isPending || signIn.isSuccess}>
            Try again
          </Button>
        </Notice>
      ) : (
        <Notice
          title={
            !LOGIN_URL
              ? 'Manga sign-in isn’t configured'
              : failed
                ? 'Sign-in didn’t finish'
                : 'Opening manga…'
          }
          text={
            !LOGIN_URL
              ? 'The manga login needs a return route to this site.'
              : failed
                ? 'Your manga session wasn’t established. Try again, or go back to Watch.'
                : 'Continuing with your account in this tab.'
          }
        >
          {LOGIN_URL && (
            <Button
              variant="primary"
              onPress={() => mutate()}
              isPending={signIn.isPending || signIn.isSuccess}
            >
              {failed ? 'Try again' : 'Continue'}
            </Button>
          )}
        </Notice>
      )}
      {signIn.error && (
        <p role="alert" {...stylex.props(styles.error)}>
          {signIn.error.message}
        </p>
      )}
      <Link to="/watch" {...stylex.props(focus.ring, styles.back)}>
        Back to Watch
      </Link>
    </div>
  )
}

const styles = stylex.create({
  back: {
    display: 'block',
    marginTop: 16,
    color: colors.textMuted,
    fontSize: 13,
  },
  error: {
    fontSize: 13,
    color: colors.danger,
  },
})
