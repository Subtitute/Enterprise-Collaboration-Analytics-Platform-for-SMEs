#!/bin/bash
# 10/12/2026: schema analytics (hypertable, continuous aggregate) - chi chay lan khoi tao dau cua volume. Chay bang
# chinh role analytics de cac doi tuong thuoc ve role do; analytics-service cung tu chay lai DDL nay khi khoi dong
# (apps/analytics-service/src/database/schema-bootstrap.ts).
set -eo pipefail
psql -v ON_ERROR_STOP=1 --username "$TIMESCALE_USER" --dbname "$TIMESCALE_DB" -f /timescale-init/001-init.sql
echo "Da khoi tao schema analytics (TimescaleDB)"
