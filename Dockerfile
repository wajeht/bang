FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d AS bun
WORKDIR /app

FROM bun AS dependencies
COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile

FROM dependencies AS dev

FROM dependencies AS build
COPY tsconfig*.json vite.config.ts ./
COPY src ./src
COPY public ./public
COPY docs/usage.md ./docs/usage.md
RUN bun run build

FROM bun AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=80 DATABASE_FILE=/data/db.sqlite
RUN mkdir /data && chown bun:bun /data
COPY --from=build /app/dist/client ./dist/client
COPY --from=build /app/dist/server/server.js ./dist/server/server.js
COPY --from=build /app/dist/server/migrations ./dist/server/migrations
USER bun
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "const r = await fetch('http://127.0.0.1:' + Bun.env.PORT + '/healthz'); process.exit(r.ok ? 0 : 1)"]
CMD ["bun", "dist/server/server.js"]
