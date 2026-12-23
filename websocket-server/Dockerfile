# Build context: repository root (pnpm workspace), so the shared lockfile is used.
# Node.js 26 LTS (Alpine), pinned by version and digest for reproducible builds.
FROM node:26.15.0-alpine@sha256:df75aada7d777a1df91caffb68473c444bd6c9704280d878e6d66b4f638a58d3 AS base

# pnpm pinned to the version declared in package.json "packageManager"
RUN npm install -g pnpm@12.29.0

FROM base AS builder
WORKDIR /app

# Workspace manifests and lockfile first, to cache the dependency layer
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY websocket-server/package.json ./websocket-server/
RUN pnpm install --frozen-lockfile --filter boggle-websocket-server

# Build TypeScript
COPY websocket-server/ ./websocket-server/
RUN pnpm --filter boggle-websocket-server build

# Isolated production dependencies (no devDependencies), resolved from the lockfile
RUN pnpm --filter boggle-websocket-server deploy --prod /prod/websocket

# Production stage
FROM node:26.15.0-alpine@sha256:df75aada7d777a1df91caffb68473c444bd6c9704280d878e6d66b4f638a58d3

WORKDIR /app

# Install wget for healthchecks
RUN apk add --no-cache wget

# Copy built files and production dependencies
COPY --from=builder /prod/websocket/node_modules ./node_modules
COPY --from=builder /prod/websocket/package.json ./
COPY --from=builder /app/websocket-server/dist ./dist

# Set environment
ENV NODE_ENV=production

# Expose ports
# 3001: Internal HTTP API (Next.js → WebSocket)
# 3002: Public WebSocket (Client → WebSocket)
EXPOSE 3001 3002

# Run the server
CMD ["node", "dist/index.js"]
