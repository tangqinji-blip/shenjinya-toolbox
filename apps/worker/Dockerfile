FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.19.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json ./packages/contracts/
COPY packages/contracts/src ./packages/contracts/src
COPY apps/api/package.json ./apps/api/package.json
COPY apps/api/prisma ./apps/api/prisma
COPY apps/worker/package.json apps/worker/tsconfig.json ./apps/worker/
COPY apps/worker/src ./apps/worker/src
COPY apps/miniprogram/package.json ./apps/miniprogram/package.json

RUN pnpm install --frozen-lockfile
RUN pnpm prisma:generate
RUN pnpm build:worker

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update \
  && apt-get install -y --no-install-recommends libreoffice-core libreoffice-writer poppler-utils unzip fonts-noto-cjk \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare pnpm@11.19.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/api/prisma ./apps/api/prisma
COPY apps/worker/package.json ./apps/worker/package.json
COPY apps/miniprogram/package.json ./apps/miniprogram/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/apps/worker/dist ./apps/worker/dist
COPY --from=builder /app/packages/contracts/dist ./packages/contracts/dist

RUN mkdir -p /data && chown node:node /data
USER node

CMD ["node", "apps/worker/dist/main.js"]
