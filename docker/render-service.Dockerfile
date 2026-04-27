FROM node:20-alpine

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json tsconfig.base.json .npmrc ./
COPY lib ./lib
COPY services ./services

ARG SERVICE_NAME
RUN test -n "$SERVICE_NAME"

RUN pnpm install --frozen-lockfile
RUN pnpm --filter "@collexionis/lib" build
RUN pnpm --filter "@collexionis/${SERVICE_NAME}" build

WORKDIR /app/services/domains/${SERVICE_NAME}

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["pnpm", "start"]
