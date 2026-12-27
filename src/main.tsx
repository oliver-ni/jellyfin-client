import '@fontsource-variable/inter'
import './styles/global.css'
import './lib/auth'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { installFavicon } from './brand'
import { LoadError } from './components/LoadError'
import { queryClient } from './lib/query'
import { routeTree } from './routeTree.gen'

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  // Pages cross-fade and pressed artwork morphs; search-param changes on a page do neither.
  defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? [] : false) },
  defaultErrorComponent: LoadError,
  defaultStructuralSharing: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

installFavicon()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
