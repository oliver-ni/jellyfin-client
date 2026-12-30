#!/bin/sh
# Writes the same-origin proxies nginx.conf includes: /sso/ to the Jellyfin at $JELLYFIN_URL with
# the Host kept, so its SSO plugin's pages run on this origin (see src/lib/sso.ts); /seerr/ to the
# Seerr at $SEERR_URL so the client can use its cookie session without CORS; and read-only
# /sonarr/ and /radarr/ to $SONARR_URL and $RADARR_URL with their API keys added here, open only to
# requests carrying a Seerr session, plus a POST to /sonarr/refresh-downloads and
# /radarr/refresh-downloads that sends the one command they take. Each is skipped when its variables
# are unset.
set -e
: > /etc/nginx/proxies.conf
[ -z "$JELLYFIN_URL" ] || cat >> /etc/nginx/proxies.conf <<CONF
location /sso/ {
  proxy_pass ${JELLYFIN_URL%/}/sso/;
  proxy_ssl_server_name on;
  proxy_set_header Host \$host;
  proxy_set_header X-Forwarded-Proto \$scheme;
}
CONF
[ -z "$SEERR_URL" ] || cat >> /etc/nginx/proxies.conf <<CONF
location /seerr/ {
  proxy_pass ${SEERR_URL%/}/;
  proxy_ssl_server_name on;
  proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto \$scheme;
}
location = /seerr-session {
  internal;
  proxy_pass ${SEERR_URL%/}/api/v1/auth/me;
  proxy_ssl_server_name on;
  proxy_pass_request_body off;
  proxy_set_header Content-Length "";
}
CONF
arr() { # arr <name> <url> <api key> <paths> [query]
  [ -z "$2" ] || [ -z "$3" ] || [ -z "$SEERR_URL" ] || cat >> /etc/nginx/proxies.conf <<CONF
location ~ ^/$1/api/v3/($4)\$ {
  limit_except GET { deny all; }
  if (\$args !~ "${5:-.*}") { return 404; }
  auth_request /seerr-session;
  rewrite ^/$1(/.*)\$ \$1 break;
  proxy_pass ${2%/};
  proxy_ssl_server_name on;
  proxy_set_header X-Api-Key "$3";
  proxy_set_header Cookie "";
}
CONF
}
refresh() { # refresh <name> <url> <api key>
  [ -z "$2" ] || [ -z "$3" ] || [ -z "$SEERR_URL" ] || cat >> /etc/nginx/proxies.conf <<CONF
location = /$1/refresh-downloads {
  limit_except POST { deny all; }
  auth_request /seerr-session;
  rewrite ^ /api/v3/command break;
  proxy_pass ${2%/};
  proxy_ssl_server_name on;
  proxy_set_header X-Api-Key "$3";
  proxy_set_header Cookie "";
  proxy_set_header Content-Type application/json;
  proxy_set_body '{"name":"RefreshMonitoredDownloads"}';
}
CONF
}
arr sonarr "$SONARR_URL" "$SONARR_API_KEY" 'series|episode|queue'
# Imports only: other history events carry download links with indexer keys.
arr sonarr "$SONARR_URL" "$SONARR_API_KEY" 'history/series' '^seriesId=[0-9]+&eventType=3$'
arr radarr "$RADARR_URL" "$RADARR_API_KEY" 'movie|queue'
refresh sonarr "$SONARR_URL" "$SONARR_API_KEY"
refresh radarr "$RADARR_URL" "$RADARR_API_KEY"
