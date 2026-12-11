# Member website: one container serving the member portal (React app + API).
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY frontend/package*.json frontend/
RUN npm ci --prefix frontend
COPY frontend frontend
RUN npm run build --prefix frontend

FROM node:22-bookworm-slim
# The website (and the phone app, which opens it) is the member portal; with
# OFFICERS_ONLINE=true officers can sign in there too. Setup, the scheduler and
# server-level controls (cloud link, restore, delete-all) stay on the desktop app.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000 PORTAL=members OFFICERS_ONLINE=true DB_PATH=/data/ivgva.db STORAGE_DIR=/data/storage
WORKDIR /app
COPY backend/package*.json backend/
RUN npm ci --omit=dev --prefix backend
COPY backend backend
COPY --from=build /app/frontend/dist frontend/dist
VOLUME /data
EXPOSE 4000
CMD ["node", "backend/server.js"]
