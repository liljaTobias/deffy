FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build \
    && test -s dist/admin.html \
    && grep -q manifest.webmanifest dist/index.html \
    && grep -q registerSW.js dist/index.html \
    && ! grep -Eq "manifest.webmanifest|registerSW.js" dist/admin.html \
    && test -s dist/apple-touch-icon.png \
    && test -s dist/icons/icon-192.png \
    && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DB_PATH=/data/deffy.sqlite
RUN mkdir /data && chown node:node /data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY src/server ./src/server
COPY src/shared ./src/shared
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "src/server/index.ts"]
