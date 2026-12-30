# jellyfin-client

A web client for [Jellyfin](https://jellyfin.org) with its own look: a cinematic home page,
one page per title with seasons and episodes inline, a `/` search palette, a custom player, and
optional [Seerr](https://github.com/seerr-team/seerr) integration for requesting what the library
is missing and watching it download.

![Home](docs/home.jpg)

<table>
  <tr>
    <td><img src="docs/series.jpg" alt="Series page"></td>
    <td><img src="docs/episode.jpg" alt="Episode expanded inline"></td>
  </tr>
  <tr>
    <td><img src="docs/library.jpg" alt="Library"></td>
    <td><img src="docs/search.jpg" alt="Search palette with Seerr results"></td>
  </tr>
</table>

## Stack

- React 19 + TypeScript, Vite SPA
- TanStack Router (file-based routes) + TanStack Query (IndexedDB-persisted cache)
- StyleX + React Aria Components, Motion
- Typed API client generated from the Jellyfin OpenAPI spec with `@hey-api/openapi-ts`
- oxlint + oxfmt, Vitest

## Develop

```sh
npm install
npm run dev
```

Three optional build-time variables tailor a build to one setup (set them in the shell, a `.env.local`,
or as Docker `--build-arg`s); leave them unset for a generic build:

- `VITE_JELLYFIN_URL=https://jellyfin.example.com` — the server this build signs into, so the login
  page skips the address step. Otherwise the server is entered at runtime.
- `VITE_BRAND_MARK=🍵` — an emoji or short glyph used as the header mark and favicon. Otherwise a
  neutral icon is used.
- `VITE_SSO_PROVIDER=ochazuke` — with `VITE_JELLYFIN_URL`, sign-in leads with "Continue with
  <server> account" through that provider of the server's
  [SSO plugin](https://github.com/9p4/jellyfin-plugin-sso), and username/password move behind a
  link. The plugin's pages have to run on the client's origin, so `/sso/*` is proxied to the
  server with the Host header kept: the dev server does it by itself, the Docker image from
  `JELLYFIN_URL`, anywhere else copy nginx's `/sso/` block from `docker/proxies.sh`. Register
  `https://<client origin>/sso/OID/redirect/<provider>` as a redirect URI with the provider. How
  the hand-off works is in `src/lib/sso.ts`.

Seerr is reached through the app's own origin at `/seerr`; point the dev proxy at an instance with
`SEERR_URL=https://seerr.example.com npm run dev` (or a `.env.local`). Its session is made from the
Jellyfin one through Quick Connect, so nobody types a password twice; turn Quick Connect on in the
server's settings.

With Sonarr reachable too, the request pages say why a show isn't downloading (unmonitored, not
aired, last searched, import blocked). It and Radarr are read through same-origin `/sonarr` and
`/radarr` proxies that add the API key on the way and admit only a handful of GETs and a
`refresh-downloads` POST (it keeps download progress moving), so the keys
never reach the browser: `SONARR_URL=https://sonarr.example.com SONARR_API_KEY=… npm run dev`, and
`RADARR_URL` with `RADARR_API_KEY` the same way. The Docker image does the same from the same
variables (see `docker/proxies.sh`); behind another server, copy its `/sonarr/` and `/radarr/`
blocks.

The same reads fill the source menu on a show or film: each file's release or original name, quality
and release group. Sonarr keeps original names in its import history, so the proxy also has to allow
`history/series`, but only with `eventType=3`: other events carry download links with indexer keys.

What Sonarr's and Radarr's searches found, and why they rejected it, shows when the host serves a
`/request-reasons.json` in the shape of `src/lib/request-reasons.ts`. Neither app keeps that, so it
has to be collected from their debug logs.

Who else has watched each episode of a show, and how far in they are, shows when the host serves
`/watch-progress/<series id>` in the shape of `src/lib/watch-progress.ts`. Jellyfin only tells a user
their own progress, so it has to be read with an admin's API key, which stays on the server. Point the
dev proxy at one with `WATCH_PROGRESS_URL`.

Episodes show as a list, one season at a time, or as a grid of every season at once, which opens at
the episode you're on. Grid tiles show details on hover or keyboard focus, and tapping opens a detail
sheet; full metadata is fetched only for the open episode, not every tile. The view and selection
survive reloads. Continuous anime is numbered by absolute episode number, as in home, search and the
player; the list keeps the original season/episode coordinates beside it.

Absolute numbering needs Sonarr, and a Seerr session to reach it. It is not enabled just because a show is anime:
the bundled [Anime-Lists](https://github.com/Anime-Lists/anime-lists) snapshot must explicitly mark it
absolute, or map it to a single regular AniDB run, and Sonarr must have multiple regular seasons
and unique absolute numbers covering the library, joined by TVDB **episode ids** rather than
potentially different season orders. Episodes without a match keep their number in the season. No media files or server settings change.
To update the snapshot, change `REVISION` in `dev/update-episode-numbering.py` to the desired upstream
commit, then run `python3 dev/update-episode-numbering.py` and `npm run fmt`.

### Throwaway Jellyfin + Seerr + Sonarr + Radarr

`dev/seed.sh` brings up all four in Docker (needs `docker compose`, `ffmpeg`, `jq`), generates a
small library of test-pattern clips filed under real titles so metadata and artwork resolve, and
completes the setup wizards. Sonarr and Radarr have no indexer, so requests stay stuck at "not searched yet".
Re-running it is a no-op for everything already done; data lives in `dev/data`.

```sh
./dev/seed.sh
key() { sed -n 's:.*<ApiKey>\(.*\)</ApiKey>.*:\1:p' "dev/data/$1/config.xml"; }
SEERR_URL=http://localhost:5055 \
  SONARR_URL=http://localhost:8989 SONARR_API_KEY=$(key sonarr) \
  RADARR_URL=http://localhost:7878 RADARR_API_KEY=$(key radarr) npm run dev
```

Sign in with server `http://localhost:8096`, user `devin`, password `devin`. Haikyu!! and Mob Psycho
100 are deliberately incomplete so the request flows have something to do.

## Regenerate the API client

`src/api/gen` holds only the endpoints listed in `openapi-ts.config.ts`, generated from a running
server's own API description:

```sh
JELLYFIN_URL=http://localhost:8096 npm run generate
```

## Scripts

| Command             | Purpose                      |
| ------------------- | ---------------------------- |
| `npm run dev`       | Vite dev server              |
| `npm run build`     | Typecheck + production build |
| `npm run typecheck` | `tsc`                        |
| `npm run lint`      | oxlint                       |
| `npm run fmt`       | oxfmt (write)                |
| `npm run fmt:check` | oxfmt (check)                |
| `npm run test`      | Vitest                       |
| `npm run generate`  | Regenerate `src/api/gen`     |

## Docker

```sh
docker build -t jellyfin-client .
docker run -p 8080:80 jellyfin-client
```

Serves the static build with nginx; the Jellyfin server URL is entered at sign-in.

## Nix

`nix build` puts the `dist/` tree in `result`. Consumers get the same package from the flake and set
the build-time variables through its arguments:

```nix
inputs.jellyfin-client.url = "github:oliver-ni/jellyfin-client";

jellyfin-client.packages.${system}.default.override {
  jellyfinUrl = "https://jellyfin.example.com";
  ssoProvider = "ochazuke";
  brandMark = "🍵";
}
```

`package-lock.hash` pins the npm dependencies for the sandboxed build; regenerate it in the same
commit as any `package-lock.json` change:

```sh
prefetch-npm-deps package-lock.json > package-lock.hash
```

`nix develop` gives a shell with Node and `prefetch-npm-deps`.

## Manga preview

`/read` has a Komga library, chapter reader and manga requests. It shares the UI components,
but keeps the Komga and Suwayomi integration in their own modules; the Watch navigation is
unchanged while the final home for manga is being decided.

Set `VITE_KOMGA_URL=https://komga.example.com` (Nix: `komgaUrl`) and allow the client's origin in
Komga's `komga.cors.allowed-origins`. Also set `VITE_KOMGA_LOGIN_URL=https://komga.example.com/client-login`
(Nix: `komgaLoginUrl`) to a proxy route that starts Komga's OIDC sign-in and returns to
`https://<client origin>/read/auth` on success or failure. Read starts this automatically in the
same tab and resumes the original manga page. Failed sign-in offers Retry/Back to Watch, never
a redirect loop. There are no popups or polling.

With Jellyfin and Komga using the same identity provider, its existing login is normally reused;
Komga still has its own per-user session and permissions. Expired identity sessions and first-time
consent may need interaction. A Jellyfin username/password login cannot authorize Komga.
Komga's default OIDC success redirect is its own root, not a configurable client return URL:
the proxy must remember **only** client-initiated flows with a short-lived secure HTTP-only cookie,
redirect those returns to the fixed client callback, and leave native Komga sign-in alone. Do not
accept an arbitrary external return URL. No Komga password or service-account key enters the client.

Watch sign-in/out never waits for Komga. On entering Read (including a direct chapter link),
Read clears any manga session left by another app account before starting its own sign-in.
Failed cleanup stays blocked and can be retried; neither cached manga nor a callback for the
previous account is accepted. If the identity provider still returns the previous manga user
after an app-account switch, Read asks you to switch accounts instead of opening that library.

Requests use the existing Seerr-authenticated `/suwayomi` proxy. For development,
`SUWAYOMI_REQUESTS_URL` can point to the narrow manga-requests service; do not point it at the
unrestricted Suwayomi server.

In the reader, tap the centre or press H to toggle controls. Choose right-to-left, left-to-right,
scroll, or the series default; fit to the page or width, and jump with the page slider. Arrow
keys, Space and Page Up/Down turn pages. Swipe horizontally on touch screens. Settings stay on
this device; bookmarks are saved to Komga, including when leaving a chapter. Failed images and
bookmark saves have explicit retries. The request screen searches supported sources, lets you
choose a translation group, and shows download progress after a request.
