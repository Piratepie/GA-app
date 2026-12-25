# syntax=docker/dockerfile:1
# One image that serves the API and the web app. It runs its own database migrations at start.

FROM node:24-slim AS base
# Prisma picks its migration engine by the OpenSSL version it finds, so both stages need the same one
RUN apt-get update \
  && apt-get install --yes --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app
RUN npm install --global pnpm@10
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/test-utils/package.json packages/test-utils/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile --filter @ga-app/api... --filter @ga-app/web...
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
  pnpm db:generate \
  && pnpm --filter @ga-app/shared build \
  && pnpm --parallel --filter @ga-app/api --filter @ga-app/web build \
  && pnpm --filter @ga-app/api deploy --prod --legacy /out \
  && find apps/web/dist -name '*.map' -delete

FROM base
RUN mkdir -p /data/files \
  && chown -R node:node /data
WORKDIR /app
COPY --from=build /out ./
COPY --from=build /app/apps/web/dist ./web
COPY LICENSE ./
ENV NODE_ENV=production \
  PORT=3000 \
  STATIC_WEB_DIR=/app/web \
  STORAGE_LOCAL_DIR=/data/files
USER node
VOLUME /data/files
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/index.js"]
