# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS deps

RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app

COPY package.json package-lock.json .npmrc ./

# Install all dependencies including dev for build tools, then rebuild native modules
RUN --mount=type=cache,target=/root/.npm \
    npm install --global "$(node -p 'require("./package.json").packageManager')" --ignore-scripts --no-audit --no-fund && \
    npm ci --no-audit --no-fund && \
    npm rebuild bcrypt better-sqlite3 esbuild --ignore-scripts=false

# Keep pruning independent of application changes.
FROM deps AS prod-deps
RUN npm prune --omit=dev --no-audit --no-fund

FROM deps AS build
COPY --link tsconfig*.json ./
COPY --link scripts ./scripts
COPY --link README.md ./
COPY --link public ./public
COPY --link src ./src

# Build with TypeScript incremental compilation (excluding tests) and minify
RUN node --run build:prod && \
    rm -rf src/tests src/**/*.test.* && \
    find dist -name "*.map" -delete && \
    find src/routes -name "*.ts" -delete && \
    find src/routes -name "*.js" -delete && \
    rm -f public/tsconfig.json && \
    rm -rf dist/scripts && \
    rm -f dist/src/type.js && \
    rm -rf vitest.config.* && \
    rm -rf eslint.config.* && \
    rm -rf playwright.config.*

# Local development only. compose.yaml targets this stage and mounts the source over /usr/src/app.
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS dev

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    libnss3 \
    libatk-bridge2.0-0 \
    libdrm2 \
    libxkbcommon0 \
    libgbm1 \
    libasound2 \
    sqlite3 && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Tell Playwright to skip downloading browsers and use system Chromium
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
ENV CHROME_BIN=/usr/bin/chromium
ENV CHROME_PATH=/usr/bin/chromium

RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app

COPY package.json package-lock.json .npmrc ./

RUN npm install --global "$(node -p 'require("./package.json").packageManager')" --ignore-scripts --no-audit --no-fund && \
    npm ci && \
    npm rebuild bcrypt better-sqlite3 esbuild --ignore-scripts=false

EXPOSE 80

CMD ["npm", "run", "dev"]

FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e

# Install runtime dependencies.
# sqlite3 lets dcdb dump/inspect the production SQLite database.
RUN apt-get update && \
    apt-get install -y --no-install-recommends curl sqlite3 && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app

# Copy production dependencies before application files so code edits reuse this layer.
COPY --chown=node:node package.json package-lock.json .npmrc ./
COPY --chown=node:node --from=prod-deps /usr/src/app/node_modules ./node_modules

COPY --chown=node:node README.md ./
COPY --chown=node:node --from=build /usr/src/app/public ./public
COPY --chown=node:node --from=build /usr/src/app/src/routes ./src/routes
COPY --chown=node:node --from=build /usr/src/app/dist ./dist

USER node

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=30s --start-period=120s --retries=3 CMD curl -f http://localhost:80/healthz || exit 1

ENV APP_ENV=production

CMD ["node", "--env-file-if-exists=.env", "--no-warnings", "--max-old-space-size=512", "dist/src/server.js"]
