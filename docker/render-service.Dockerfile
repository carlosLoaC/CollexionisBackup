FROM node:20-alpine

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json tsconfig.base.json .npmrc ./
COPY lib ./lib
COPY services ./services
COPY node_modules/.pnpm/@prisma+client@*/node_modules/.prisma ./prisma-seed/.prisma

ARG SERVICE_NAME
RUN test -n "$SERVICE_NAME"

RUN pnpm install --frozen-lockfile
RUN set -e; \
	if [ -d /app/prisma-seed/.prisma/client ]; then \
		mkdir -p /app/node_modules/.prisma; \
		cp -a /app/prisma-seed/.prisma/client /app/node_modules/.prisma/; \
		for prisma_runtime_dir in /app/node_modules/.pnpm/@prisma+client@*/node_modules/.prisma; do \
			mkdir -p "$prisma_runtime_dir"; \
			cp -a /app/prisma-seed/.prisma/client "$prisma_runtime_dir/"; \
		done; \
	fi
RUN set -e; \
	for client_dir in /app/node_modules/.pnpm/@prisma+client@*/node_modules/@prisma/client; do \
		prisma_runtime_dir="$(dirname "$(dirname "$client_dir")")/.prisma"; \
		if [ -d "$client_dir" ] && [ -d "$prisma_runtime_dir/client" ]; then \
			ln -sfn ../../.prisma "$client_dir/.prisma"; \
		fi; \
	done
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
