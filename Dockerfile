# Builds the client and server.
FROM node:26-bookworm-slim AS build
WORKDIR /app
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY . .
RUN npm run build

# Only what is needed to run, plus the exact Chrome that Puppeteer expects.
FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PUPPETEER_CACHE_DIR=/opt/chrome PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --workspace server \
  && apt-get update \
  && apt-get install -y --no-install-recommends tini ca-certificates \
  && PUPPETEER_SKIP_DOWNLOAD=false npx puppeteer browsers install chrome --install-deps \
  && rm -rf /var/lib/apt/lists/* /root/.npm
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist

# Hosts do not allow Chrome's own sandbox inside a container. It only ever draws our escaped receipt page,
# with scripts off and every outside address blocked, and it runs as a user without special rights.
ENV CHROME_SANDBOX=false
USER node
# tini clears up finished Chrome processes and passes on the stop signal.
ENTRYPOINT ["tini", "--"]
CMD ["node", "server/dist/index.js"]
