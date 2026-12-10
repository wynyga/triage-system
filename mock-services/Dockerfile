# syntax=docker/dockerfile:1
# Build context: the repository root (pnpm workspace and lockfile).
#   docker build -f mock-services/Dockerfile .

FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY mock-services/package.json mock-services/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @triage/mock-services...
COPY mock-services mock-services
RUN pnpm --filter @triage/mock-services build \
 && pnpm --filter @triage/mock-services deploy --prod --ignore-scripts /out

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${MOCK_PORT:-4000}/health" > /dev/null || exit 1
CMD ["node", "dist/main.js"]
