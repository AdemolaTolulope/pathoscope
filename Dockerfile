# PATHOSCOPE — single-container deployment.
# Stage 1 builds the Vite/React frontend; stage 2 runs FastAPI and serves both
# the API and the built SPA from the same origin (no CORS, no proxy needed).

FROM node:22-alpine AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Render exposes the commit; forward it so the bundle can stamp itself.
ARG RENDER_GIT_COMMIT=""
ENV RENDER_GIT_COMMIT=$RENDER_GIT_COMMIT
RUN npm run build

FROM python:3.12-slim AS runtime
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend ./backend
COPY --from=frontend /app/dist ./dist
EXPOSE 8000
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
