# syntax=docker/dockerfile:1

FROM node:24-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
COPY shared/package.json ./shared/package.json
# The workspace postinstall generates Prisma even though the web build never
# imports it. Providing the schema keeps npm ci deterministic.
COPY server/prisma ./server/prisma

RUN npm ci

COPY tsconfig.base.json ./
COPY shared ./shared
COPY client ./client

ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build -w client

FROM nginx:1.27-alpine AS runtime
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
