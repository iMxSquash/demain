# One image for linux/amd64 and linux/arm64 (ADR-004).
FROM node:26-bookworm-slim AS build

# Next.js sends anonymous telemetry unless told otherwise: nothing leaves the
# server by default.
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# better-sqlite3 ships its prebuilt binaries for both architectures inside the
# package, but npm would still run node-gyp because of its binding.gyp: skipping
# the install scripts avoids needing Python and a compiler in the image.
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build && npm prune --omit=dev


FROM node:26-bookworm-slim

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# The full source tree is not needed to serve the app, but `scripts/`, `src/` and
# `drizzle/` must ship so that `node scripts/reset-password.ts` works inside the
# container (Node 24 and later run TypeScript natively). `messages/` is read at runtime and `public/` holds the app icons.
COPY --from=build --chown=node:node /app/package.json ./
# The licences ask for their notices to travel with every copy.
COPY --from=build --chown=node:node /app/LICENSE /app/THIRD_PARTY_NOTICES ./
COPY --from=build --chown=node:node /app/next.config.ts ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/src ./src
COPY --from=build --chown=node:node /app/scripts ./scripts
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/messages ./messages
COPY --from=build --chown=node:node /app/public ./public

# A named volume mounted here inherits this ownership on first use.
RUN mkdir /data && chown node:node /data

USER node
EXPOSE 3000

# Node, because the slim image has no curl. The start period leaves time for the
# migrations, which run before the app answers.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT || 3000}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# DEMAIN_DATA_DIR is deliberately not set here: a missing required variable must
# stop the container (see src/instrumentation-node.ts).
CMD ["node", "node_modules/next/dist/bin/next", "start"]
