FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.19.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json ./packages/contracts/
COPY packages/contracts/src ./packages/contracts/src
COPY apps/api/package.json apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/nest-cli.json ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
COPY apps/api/src ./apps/api/src
COPY apps/worker/package.json ./apps/worker/package.json
COPY apps/miniprogram/package.json ./apps/miniprogram/package.json

RUN pnpm install --frozen-lockfile
RUN pnpm prisma:generate
RUN pnpm build:api

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN corepack enable && corepack prepare pnpm@11.19.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/api/prisma ./apps/api/prisma
COPY apps/worker/package.json ./apps/worker/package.json
COPY apps/miniprogram/package.json ./apps/miniprogram/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/packages/contracts/dist ./packages/contracts/dist

RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3000
CMD ["sh", "-c", "pnpm --filter @toolbox/api prisma:migrate:deploy && node apps/api/dist/main.js"]
