# SUKURA — one process serving the API, the built client and /uploads.
#
#   docker build -t sukura .
#   docker run -p 12001:12001 --env-file .env \
#     -v sukura-data:/app/server/data -v sukura-uploads:/app/server/uploads sukura
#
# The two volumes are the whole installation: the SQLite database and every
# uploaded file. Back them up with `npm run backup` from a checkout, or by
# archiving the volumes.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=12001
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY scripts ./scripts
RUN mkdir -p server/data server/uploads /var/data && chown -R node:node /app
# Stays root on purpose. A host that mounts a volume (Render, Fly, Kubernetes) mounts
# it root-owned, so a non-root user cannot create the database file there. One process,
# no privilege boundary inside the container to cross.

EXPOSE 12001
VOLUME ["/app/server/data", "/app/server/uploads"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||12001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.js"]
