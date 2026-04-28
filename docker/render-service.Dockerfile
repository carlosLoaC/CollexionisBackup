FROM node:20-alpine

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json tsconfig.base.json .npmrc ./
COPY lib ./lib
COPY services ./services

ARG SERVICE_NAME
RUN test -n "$SERVICE_NAME"

RUN pnpm install --frozen-lockfile
RUN if [ -f "/app/lib/dist/index.js" ] && [ -f "/app/services/domains/${SERVICE_NAME}/dist/main.js" ]; then \
			echo "Using prebuilt local dist artifacts for ${SERVICE_NAME}"; \
		else \
			pnpm --filter "@collexionis/lib" build && pnpm --filter "@collexionis/${SERVICE_NAME}" build; \
		fi

WORKDIR /app/services/domains/${SERVICE_NAME}

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["pnpm", "start"]
