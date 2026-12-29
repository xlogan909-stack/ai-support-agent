# ---- Stage 1: web (React chat widget + admin -> static files in /web/dist) ----
FROM node:24-alpine AS web
WORKDIR /web

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web ./
RUN npm run build

# ---- Stage 2: build (has devDependencies + TypeScript) ----
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ---- Stage 3: runtime (only prod dependencies + compiled JS + built web app) ----
# slim (Debian, glibc), not alpine: onnxruntime-node (used for embeddings) needs glibc
FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist
COPY --from=web /web/dist ./web/dist

USER node
EXPOSE 3000
CMD ["node", "dist/src/server.js"]
