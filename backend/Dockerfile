# syntax=docker/dockerfile:1
# Build context: the repository root (the pnpm workspace provides @triage/contracts).
#   docker build -f backend/Dockerfile .

FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
# Manifests first, so the dependency layer is cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY backend/package.json backend/
# `prisma generate` runs on postinstall and needs the schema and config.
COPY backend/prisma backend/prisma
COPY backend/prisma.config.ts backend/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @triage/backend...
COPY packages/contracts packages/contracts
COPY backend backend
RUN pnpm --filter @triage/contracts build \
 && pnpm --filter @triage/backend build \
 && pnpm --filter @triage/backend deploy --prod --ignore-scripts /out

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/api/health" > /dev/null || exit 1
# Apply pending migrations, then start the API and workers (exec: node receives SIGTERM).
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
