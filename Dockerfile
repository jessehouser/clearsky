# Clearsky home dashboard. Build: docker build -t clearsky .   Run: see compose.yaml
FROM python:3.13-slim
LABEL org.opencontainers.image.title="Clearsky" \
      org.opencontainers.image.source="https://github.com/jessehouser/clearsky" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"
ARG DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg tzdata ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 1000 --home /app --shell /usr/sbin/nologin clearsky
WORKDIR /app
COPY deploy/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY app /app/app
# One data volume holds the database, backups, photos, reward images, caches and the secret key (secret.key beside the DB).
# No reverse proxy in front by default, so the client address is the socket peer, never a header.
ENV HUB_DATA_DIR=/data HUB_DB=/data/clearsky.db GOOGLE_SA_FILE=/data/google-sa.json HUB_TRUST_PEER_HEADER=off \
    PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
RUN mkdir -p /data && chown clearsky:clearsky /data
VOLUME /data
USER clearsky
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=4).status == 200 else 1)"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
