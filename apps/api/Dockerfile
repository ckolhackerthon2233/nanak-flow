# Build from the repo root:  docker build -f apps/api/Dockerfile -t nanak-flow-api .
# Secrets are injected at runtime (env vars / secret manager), never baked into the image.

FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc* ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @nanak-flow/api... --ignore-scripts
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @nanak-flow/api exec prisma generate \
 && pnpm --filter @nanak-flow/shared build \
 && pnpm --filter @nanak-flow/api build \
 && pnpm --filter @nanak-flow/api deploy --prod --ignore-scripts /out \
 && rm -rf /out/dist && cp -r apps/api/dist /out/dist

FROM node:24-alpine AS runtime
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 4000
# Run database migrations as a separate release step (`pnpm --filter @nanak-flow/api db:deploy`), not on boot.
CMD ["node", "dist/main.js"]
