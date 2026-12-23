import { createFileRoute, redirect } from '@tanstack/react-router'
import { finishLogin } from '@/komga/auth'
import { komgaQueries } from '@/komga/queries'

/** The proxy returns here after Komga's own OIDC success or failure. */
export const Route = createFileRoute('/_app/read/auth')({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(komgaQueries.me()).catch(() => null)
    if (user) throw redirect({ href: finishLogin(), replace: true })
    // Read's gate offers Retry/Back to Watch; a failed login must not auto-redirect again.
  },
})
