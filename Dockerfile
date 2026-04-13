# ─── Stage 1: Builder ────────────────────────────────────────────────────────
# Install ALL dependencies (including devDependencies) so we can run any
# build steps or pruning if needed in future. The production stage copies
# only the pruned node_modules.
FROM node:20-alpine AS builder

WORKDIR /app

# Copy manifests first to leverage Docker layer cache for npm install
COPY package*.json ./

RUN npm ci

# Copy source after deps so source changes don't bust the install cache
COPY . .

# Prune dev dependencies — produces a lean node_modules for production
RUN npm prune --production


# ─── Stage 2: Production ─────────────────────────────────────────────────────
FROM node:20-alpine AS production

# Security: run as non-root
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Copy pruned dependencies from builder
COPY --from=builder /app/node_modules ./node_modules

# Copy application source (not tests, not dev config)
COPY --from=builder /app/src ./src
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/.env.example ./.env.example

# Ensure the non-root user owns the working directory
RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

CMD ["node", "src/server.js"]
