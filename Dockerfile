# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/game-core/package.json packages/game-core/package.json
COPY packages/server/package.json packages/server/package.json
RUN npm ci --omit=dev --no-audit --no-fund --ignore-scripts

COPY packages/ ./packages/
COPY js/ ./js/
COPY styles/ ./styles/
COPY assets/ ./assets/
COPY index.html ./

FROM node:22-alpine AS run
WORKDIR /app

RUN deluser node \
    && addgroup -g 1000 ek \
    && adduser -D -u 1000 -G ek -h /app ek

COPY --from=build --chown=ek:ek /app /app

ENV NODE_ENV=production PORT=8080
USER ek
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:8080/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "packages/server/src/index.js"]
