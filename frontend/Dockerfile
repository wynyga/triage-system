# syntax=docker/dockerfile:1
#
# Build from the repository root, because @triage/contracts is a workspace package:
#   docker build -f frontend/Dockerfile --build-arg VITE_API_BASE_URL=http://localhost:3000/api .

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
ARG VITE_API_BASE_URL=http://localhost:3000/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_ENABLE_MSW=false
RUN pnpm --filter @triage/contracts build && pnpm --filter @triage/frontend build

# ─── Serve: static files only ─────────────────────────────────────────────
FROM nginx:alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
# The MSW worker is only needed in development.
RUN rm -f /usr/share/nginx/html/mockServiceWorker.js
EXPOSE 80
