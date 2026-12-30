FROM node:24-bookworm-slim AS build
RUN npm install -g pnpm@12.31.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY api/package.json api/
COPY web/package.json web/
COPY shared/package.json shared/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @perch/shared build && pnpm --filter web build && pnpm --filter api build
RUN pnpm --filter api --prod deploy --frozen-lockfile /out/api

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/api ./api
COPY --from=build /app/web/dist ./web/dist
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 3000
WORKDIR /app/api
CMD ["node", "dist/main.js"]
