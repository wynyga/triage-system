# Build from the repository root, because @triage/contracts is a workspace package:
#   docker build -f frontend/Dockerfile .
# By default the dashboard calls /api on its own origin and nginx proxies it to
# API_UPSTREAM (http://backend:3000 in docker-compose).

# ─── Build: install, build the contracts, build the static site ───────────
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable

# Manifests first, so the dependency layer is cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY frontend/package.json frontend/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@triage/frontend..."

COPY packages/contracts packages/contracts
COPY frontend frontend

# Vite inlines VITE_* variables at build time, so the API URL is a build argument.
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_ENABLE_MSW=false
RUN pnpm --filter @triage/contracts build && pnpm --filter @triage/frontend build \
    # The MSW worker is only needed in development.
    && rm -f frontend/dist/mockServiceWorker.js

# ─── Serve: static files only ─────────────────────────────────────────────
# The unprivileged image runs nginx as a non-root user and listens on 8080.
FROM nginxinc/nginx-unprivileged:alpine
COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
# Where nginx proxies /api/. Override at run time when the backend has another address.
ENV API_UPSTREAM=http://backend:3000
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
