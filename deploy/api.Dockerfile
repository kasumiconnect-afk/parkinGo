FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY parkingo-api/package.json parkingo-api/package-lock.json ./
RUN npm ci
COPY parkingo-api/prisma ./prisma
COPY parkingo-api/prisma7.config.ts ./
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build node node_modules/prisma/build/index.js generate --config prisma7.config.ts
COPY parkingo-api/tsconfig.json parkingo-api/tsconfig.build.json parkingo-api/nest-cli.json ./
COPY parkingo-api/src ./src
RUN npm run build

FROM build AS dependencies
RUN npm prune --omit=dev --ignore-scripts && npm cache clean --force

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY parkingo-api/package.json ./
RUN mkdir -p uploads/estacionamientos uploads/croquis uploads/verification_documents uploads/payment_qr private && chown -R node:node uploads private
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
