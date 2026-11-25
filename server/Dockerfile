# syntax=docker/dockerfile:1

# The build context is the repository root because the API imports the shared
# workspace package. Dependencies are installed once and reused by every stage.
FROM node:24-alpine AS deps
RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
COPY shared/package.json ./shared/package.json
# Prisma's postinstall (npm ci) generates the client and needs the schema.
COPY server/prisma ./server/prisma

RUN npm ci

FROM deps AS build
COPY tsconfig.base.json ./
COPY shared ./shared
COPY server ./server
RUN npm run build -w server

# Runtime dependencies only. The generated Prisma client is copied back from
# the deps stage because npm prune can treat node_modules/.prisma as extraneous.
FROM deps AS prod-deps
RUN npm prune --omit=dev

FROM node:24-alpine AS migrate
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/server/prisma ./server/prisma
USER node
# A one-shot migration job. It exits before the API starts.
CMD ["node", "node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "server/prisma/schema.prisma"]

FROM node:24-alpine AS runtime
RUN apk add --no-cache openssl tini
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=deps /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/server/dist ./server/dist
COPY --from=deps /app/server/prisma ./server/prisma
COPY --from=deps /app/server/package.json ./server/package.json
USER node
EXPOSE 4000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server/dist/server.js"]
