# 08/12/2026: anh cho service demo-seed (infra/docker-compose.yml, profile demo). Node chay cac script seed trong
# scripts/, docker CLI cho seed-attendance.js (ghi cham cong qua `docker exec` vao postgres/minio), pg cho buoc
# backfill lich su TimescaleDB cua seed.js. Build context la thu muc goc repo.
FROM node:20-alpine
RUN apk add --no-cache docker-cli
WORKDIR /seed
RUN npm init -y >/dev/null && npm install --omit=dev --no-audit --no-fund pg@8.12.0
COPY scripts ./scripts
CMD ["node", "scripts/demo-seed.js"]
