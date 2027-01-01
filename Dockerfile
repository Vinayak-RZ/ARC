# Arc as a website: the built pages, the Python server and ngspice. See docs/HOSTING.md.
FROM node:22-slim AS pages
WORKDIR /ui
COPY ui/package.json ui/package-lock.json ./
RUN npm ci
COPY ui/ ./
# The motor page takes its styles from the design system beside ui/.
COPY design-system/ /design-system/
# The public address, for links students share.
ARG VITE_PUBLIC_URL
RUN npm run build

FROM ubuntu:24.04
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ngspice python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/uv && /opt/uv/bin/pip install --no-cache-dir "uv==0.8.*"
WORKDIR /app
COPY pyproject.toml uv.lock README.md LICENSE hatch_build.py ./
COPY src/ src/
COPY workflows/ workflows/
COPY knowledge/ knowledge/
COPY eval/ eval/
COPY hosts/ hosts/
COPY skills/ skills/
COPY artifacts/ artifacts/
COPY docs/planning/SCORECARD.md docs/planning/
COPY assets/brand/arc-icon.png assets/brand/
COPY --from=pages /ui/dist/ ui/dist/
RUN /opt/uv/bin/uv sync --frozen --no-dev --extra control --extra power
RUN useradd --uid 10001 --no-create-home arc && mkdir /data && chown arc /data
ENV EE_REPO_ROOT=/app ARC_DATA=/data ARC_BIND=0.0.0.0 PORT=8080 MPLBACKEND=Agg MPLCONFIGDIR=/tmp/matplotlib PYTHONDONTWRITEBYTECODE=1
USER arc
EXPOSE 8080
CMD ["/app/.venv/bin/python", "-m", "electrical_engineer.ui_server.hosted"]
