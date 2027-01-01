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
RUN bun run build && mkdir /data

# The program brings everything it needs except the C library.
FROM gcr.io/distroless/base-debian12@sha256:fabbf1c0c357a3d42550111351daed089b20a2c954df13ee2fcff60602515e84 AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 DATABASE_FILE=/data/db.sqlite
COPY --from=build --chown=1000:1000 /data /data
COPY --from=build /app/dist/bang /usr/local/bin/bang
USER 1000:1000
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["bang", "healthcheck"]
CMD ["bang"]
