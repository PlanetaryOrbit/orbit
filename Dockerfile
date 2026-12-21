FROM node:24-alpine

ARG NODE_OPTIONS="--max-old-space-size=4096"
ENV NODE_OPTIONS="${NODE_OPTIONS}"
ARG DATABASE_CONFIGURED=false
ENV NEXT_PUBLIC_DATABASE_CHECK=${DATABASE_CONFIGURED}
ENV NEXT_TELEMETRY_DISABLED=1
ENV CI=true

WORKDIR /usr/src/app

RUN corepack enable && corepack prepare pnpm@11.22.0 --activate \
    && mkdir -p /usr/src/app/.next \
    && chown node:node /usr/src/app /usr/src/app/.next

COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY --chown=node:node prisma ./prisma/

USER node

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store,uid=1000,gid=1000 \
    pnpm install --frozen-lockfile --prefer-offline --store-dir=/pnpm/store

RUN pnpm exec prisma generate

COPY --chown=node:node . .

RUN --mount=type=cache,id=next-cache,target=/usr/src/app/.next/cache,uid=1000,gid=1000 \
    ./node_modules/.bin/prisma generate && ./node_modules/.bin/next build --webpack

USER root
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
USER node

EXPOSE 3000

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["pnpm", "run", "start"]
