FROM node:24-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build
FROM python:3.13-slim AS deps
WORKDIR /srv
RUN pip install --no-cache-dir uv==0.13.17
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
FROM python:3.13-slim
WORKDIR /srv

RUN apt-get update \
    && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/*
    
RUN /usr/local/bin/python -m pip uninstall -y pip

RUN useradd -u 10001 -m kontur \
    && mkdir -p /var/lib/lms/media \
    && chown kontur /var/lib/lms/media
COPY --from=deps /srv/.venv .venv
COPY --from=web /web/dist static
COPY backend/app app
COPY backend/migrations migrations
COPY backend/alembic.ini .
ENV MEDIA_ROOT=/var/lib/lms/media PATH="/srv/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1
USER kontur
EXPOSE 8000
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000","--no-access-log","--forwarded-allow-ips=*"]
