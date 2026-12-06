FROM node:24-bookworm-slim AS inspector-build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY src/ src/
COPY admin-frontend/src/watchJobUpdates.js admin-frontend/src/
COPY public/ public/
RUN npm run build

FROM node:24-bookworm-slim AS admin-build
WORKDIR /app/admin-frontend
COPY admin-frontend/package.json admin-frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY admin-frontend/index.html admin-frontend/vite.config.mjs ./
COPY admin-frontend/src/ src/
COPY admin-frontend/public/ public/
COPY backend/bids/tier_rate_defaults.json /app/backend/bids/
RUN npm run build

FROM python:3.13-slim-bookworm AS backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt 'gunicorn>=23,<24'
COPY backend/manage.py ./
COPY backend/accounts/ accounts/
COPY backend/bids/ bids/
COPY backend/config/ config/
RUN python manage.py collectstatic --noinput \
    && groupadd --gid 10001 app \
    && useradd --uid 10001 --gid app --no-create-home app
ENV DJANGO_SETTINGS_MODULE=config.production
USER app
CMD ["gunicorn", "config.wsgi:application", "--bind=0.0.0.0:8000", "--worker-class=gthread", "--threads=32", "--access-logfile=-"]

FROM caddy:2-alpine AS proxy
COPY deployment/droplet/Caddyfile /etc/caddy/Caddyfile
COPY --from=admin-build /app/admin-frontend/dist/ /srv/admin/
COPY --from=inspector-build /app/dist/ /srv/inspector/
COPY --from=backend /app/staticfiles/ /srv/django-static/
