import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import stylex from '@stylexjs/unplugin'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}
const rootDir = fileURLToPath(new URL('.', import.meta.url))
const srcDir = fileURLToPath(new URL('./src', import.meta.url))

// Reads Sonarr and Radarr allow through their proxies; the API keys stay on this side of them.
const ARR_READS = {
  sonarr:
    /^\/sonarr\/api\/v3\/((series|episode|queue)(\?|$)|history\/series\?seriesId=\d+&eventType=3$)/,
  radarr: /^\/radarr\/api\/v3\/(movie|queue)(\?|$)/,
}

// The one command they take, sent from here so that no other can be.
const REFRESH_DOWNLOADS = JSON.stringify({ name: 'RefreshMonitoredDownloads' })

const arrProxy = (
  app: keyof typeof ARR_READS,
  target: string,
  key = '',
): Record<string, ProxyOptions> => ({
  [`/${app}/refresh-downloads`]: {
    target,
    changeOrigin: true,
    rewrite: () => '/api/v3/command',
    headers: {
      'X-Api-Key': key,
      'Content-Type': 'application/json',
      'Content-Length': `${REFRESH_DOWNLOADS.length}`,
    },
    bypass: (req) => (req.method === 'POST' ? undefined : false),
    configure: (proxy) => proxy.on('proxyReq', (req) => req.write(REFRESH_DOWNLOADS)),
  },
  [`/${app}`]: {
    target,
    changeOrigin: true,
    rewrite: (p: string) => p.slice(app.length + 1),
    headers: { 'X-Api-Key': key },
    bypass: (req) =>
      req.method === 'GET' && ARR_READS[app].test(req.url ?? '') ? undefined : false,
  },
})

// Seerr sends no CORS headers and Sonarr and Radarr want an API key, so the client reaches them
// through same-origin `/seerr`, `/sonarr` and `/radarr` proxies: these in development, nginx (see
// nginx.conf) in the container. The SSO plugin's pages have to run on this origin too (see
// src/lib/sso.ts), so `/sso` is passed through with the Host header kept.
const proxies = (env: Record<string, string>) => ({
  ...(env.SUWAYOMI_REQUESTS_URL && {
    '/suwayomi': {
      target: env.SUWAYOMI_REQUESTS_URL,
      changeOrigin: true,
      rewrite: (p: string) => p.slice(9),
    },
  }),
  ...(env.VITE_SSO_PROVIDER &&
    env.VITE_JELLYFIN_URL && { '/sso': { target: env.VITE_JELLYFIN_URL } }),
  ...(env.SEERR_URL && {
    '/seerr': { target: env.SEERR_URL, changeOrigin: true, rewrite: (p: string) => p.slice(6) },
  }),
  ...(env.WATCH_PROGRESS_URL && {
    '/watch-progress': { target: env.WATCH_PROGRESS_URL, rewrite: (p: string) => p.slice(15) },
  }),
  ...(env.SONARR_URL && arrProxy('sonarr', env.SONARR_URL, env.SONARR_API_KEY)),
  ...(env.RADARR_URL && arrProxy('radarr', env.RADARR_URL, env.RADARR_API_KEY)),
})

export default defineConfig(({ mode }) => ({
  server: {
    proxy: proxies(loadEnv(mode, rootDir, '')),
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Persisted query data is parsed into the client's own shapes, so a new build drops it.
    __BUILD_ID__: JSON.stringify(Date.now().toString(36)),
  },
  resolve: {
    alias: { '@': srcDir },
  },
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    stylex.vite({
      useCSSLayers: true,
      aliases: { '@/*': [`${srcDir}/*`] },
      unstable_moduleResolution: { type: 'commonJS', rootDir },
    }),
    react(),
  ],
  build: {
    target: 'es2022',
  },
}))
