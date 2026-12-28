import { defineConfig } from '@hey-api/openapi-ts'

/** The endpoints the client calls. Add one here, then run `npm run generate`. */
const OPERATIONS = [
  'GET /Items',
  'GET /Items/Filters',
  'GET /Items/Latest',
  'GET /Items/{itemId}',
  'GET /Items/{itemId}/Similar',
  'GET /MediaSegments/{itemId}',
  'GET /Shows/{seriesId}/Episodes',
  'GET /Shows/{seriesId}/Seasons',
  'GET /Shows/NextUp',
  'GET /System/Info/Public',
  'GET /UserItems/Resume',
  'GET /Users/Me',
  'GET /UserViews',
  'POST /Items/{itemId}/PlaybackInfo',
  'POST /QuickConnect/Authorize',
  'POST /Sessions/Logout',
  'POST /Sessions/Playing',
  'POST /Sessions/Playing/Progress',
  'POST /Sessions/Playing/Stopped',
  'POST /UserFavoriteItems/{itemId}',
  'DELETE /UserFavoriteItems/{itemId}',
  'POST /UserPlayedItems/{itemId}',
  'DELETE /UserPlayedItems/{itemId}',
  'POST /Users/AuthenticateByName',
]

const server = process.env.JELLYFIN_URL ?? 'http://localhost:8096'

export default defineConfig({
  input: `${server}/api-docs/openapi.json`,
  parser: {
    filters: { operations: { include: OPERATIONS }, orphans: false },
  },
  output: {
    path: './src/api/gen',
    clean: true,
  },
  plugins: [
    {
      name: '@hey-api/client-fetch',
      runtimeConfigPath: './src/api/client-config',
      baseUrl: false,
    },
    { name: '@hey-api/typescript', enums: false },
    { name: '@hey-api/sdk', client: true },
    { name: '@tanstack/react-query' },
  ],
})
