# Upstream's image with its Debian packages updated, three build-time
# binaries removed (the depot CLI and the two esbuild binaries), and the
# npm packages below replaced by their fixed versions.
ARG BASE
FROM ${BASE}
RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && rm -rf /var/lib/apt/lists/* \
 && rm -rf /calcom/node_modules/@depot \
           /calcom/node_modules/@esbuild/linux-x64 \
           /calcom/node_modules/trigger.dev/node_modules/@esbuild/linux-x64
# Swaps a package's own files for another version's, keeping its node_modules.
RUN set -e; cd /tmp; \
    swap() { \
      spec="$1"; shift; \
      npm pack --silent "$spec" > pack.txt; mkdir pkg; tar -xzf "$(cat pack.txt)" -C pkg --strip-components=1; \
      for d in "$@"; do \
        [ -f "$d/package.json" ] || { echo "missing $d" >&2; exit 1; }; \
        find "$d" -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +; \
        cp -R pkg/. "$d"/; \
        echo "$d -> $(node -p "require('$d/package.json').version")"; \
      done; \
      rm -rf pkg "$(cat pack.txt)" pack.txt; \
    }; \
    swap cross-spawn@7.1.0 /calcom/node_modules/cross-spawn /usr/local/lib/node_modules/npm/node_modules/cross-spawn; \
    swap cross-spawn@6.0.7 /calcom/node_modules/npm-run-all/node_modules/cross-spawn; \
    swap websocket-extensions@0.2.0 /calcom/node_modules/websocket-extensions /calcom/apps/web/.next/standalone/node_modules/websocket-extensions; \
    swap websocket-driver@0.8.0 /calcom/node_modules/websocket-driver /calcom/apps/web/.next/standalone/node_modules/websocket-driver; \
    rm -rf /root/.npm
# Replaces mongodb with a fixed major version, its own dependencies nested under it.
RUN set -e; mkdir /tmp/m; cd /tmp/m; echo '{}' > package.json; \
    npm install --silent --no-save --no-audit --no-fund --omit=peer --omit=optional --ignore-scripts mongodb@7.8.0; \
    d=/calcom/node_modules/mongodb; \
    [ -f "$d/package.json" ] || { echo "missing $d" >&2; exit 1; }; \
    rm -rf "$d"; cp -R node_modules/mongodb "$d"; mkdir -p "$d/node_modules"; \
    for p in node_modules/*; do [ "$p" = node_modules/mongodb ] || cp -R "$p" "$d/node_modules/"; done; \
    cd /calcom; node -e "require('mongodb'); require('@boxyhq/saml-jackson')"; \
    echo "$d -> $(node -p "require('$d/package.json').version")"; \
    rm -rf /tmp/m /root/.npm
