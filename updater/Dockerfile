# The optional updater (ADR-029). Built from the root of the repository:
#   docker build -f updater/Dockerfile -t ghcr.io/imxsquash/demain-updater:latest .
# It has no npm package: Node.js runs the TypeScript files as they are.
FROM docker:29-cli AS docker

FROM node:26-alpine

COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose

WORKDIR /app
# package.json says that the files are ES modules.
COPY package.json LICENSE ./
COPY src/domain/app-version.ts src/domain/update-protocol.ts ./src/domain/
COPY src/storage/data-files.ts src/storage/source-url.ts src/storage/update-files.ts ./src/storage/
COPY updater/*.ts ./updater/

# An empty volume takes the ownership found here, and the app must be able to write to it.
RUN mkdir /data /var/lib/demain-updater && chown node:node /data

# Root, because the Docker socket belongs to it: another user would change nothing,
# the socket alone is worth root on the server (ADR-029).
# nosemgrep: dockerfile.security.missing-user.missing-user
CMD ["node", "updater/main.ts"]
