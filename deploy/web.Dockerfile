FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY parking-go-front/package.json parking-go-front/package-lock.json ./
RUN npm ci
COPY parking-go-front/ ./
ARG PUBLIC_ORIGIN
ENV VITE_BACKEND_URL=${PUBLIC_ORIGIN} VITE_API_URL=${PUBLIC_ORIGIN}/api
RUN test -n "$PUBLIC_ORIGIN" && npm run build
FROM caddy:2-alpine
COPY --from=build /app/dist /srv
COPY deploy/Caddyfile /etc/caddy/Caddyfile
