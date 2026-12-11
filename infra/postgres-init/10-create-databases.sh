#!/bin/bash
# 10/12/2026: gop CSDL - 1 server PostgreSQL (image TimescaleDB) thay 8 container Postgres + TimescaleDB +
# MongoDB. Van giu "database-per-service": moi service 1 database + 1 role rieng, role nay la chu so huu DB
# cua minh va khong ket noi duoc DB cua service khac (REVOKE CONNECT tu PUBLIC).
#
# Chay lan khoi tao dau (docker-entrypoint-initdb.d) VA moi lan `docker compose up` qua service postgres-provision
# (10/12/2026) - moi lenh deu idempotent, nen service moi (vd accounting) co database ngay ca tren volume cu.
# Ten DB/role/mat khau lay tu bien moi truong (infra/.env), giong het truoc day nen .env cu dung lai duoc.
# Khong dung `set -u`: file co the duoc entrypoint "source" (khi mat bit thuc thi tren o dia Windows).
set -eo pipefail

create_service_db() {
  local db="$1" user="$2" password="$3"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v db="$db" -v usr="$user" -v pwd="$password" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'usr', :'pwd')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'usr') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db', :'usr')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', :'db') \gexec
SQL
  echo "Da tao database $db (chu so huu $user)"
}

create_service_db "$POSTGRES_IAM_DB" "$POSTGRES_IAM_USER" "$POSTGRES_IAM_PASSWORD"
create_service_db "$POSTGRES_PT_DB" "$POSTGRES_PT_USER" "$POSTGRES_PT_PASSWORD"
create_service_db "$POSTGRES_DOC_DB" "$POSTGRES_DOC_USER" "$POSTGRES_DOC_PASSWORD"
create_service_db "$POSTGRES_CRM_DB" "$POSTGRES_CRM_USER" "$POSTGRES_CRM_PASSWORD"
create_service_db "$POSTGRES_HRM_DB" "$POSTGRES_HRM_USER" "$POSTGRES_HRM_PASSWORD"
create_service_db "$POSTGRES_ML_DB" "$POSTGRES_ML_USER" "$POSTGRES_ML_PASSWORD"
create_service_db "$POSTGRES_MESSAGING_DB" "$POSTGRES_MESSAGING_USER" "$POSTGRES_MESSAGING_PASSWORD"
create_service_db "$POSTGRES_INVENTORY_DB" "$POSTGRES_INVENTORY_USER" "$POSTGRES_INVENTORY_PASSWORD"
create_service_db "$POSTGRES_NOTIFICATION_DB" "$POSTGRES_NOTIFICATION_USER" "$POSTGRES_NOTIFICATION_PASSWORD"
create_service_db "$POSTGRES_ACCOUNTING_DB" "$POSTGRES_ACCOUNTING_USER" "$POSTGRES_ACCOUNTING_PASSWORD"
create_service_db "$TIMESCALE_DB" "$TIMESCALE_USER" "$TIMESCALE_PASSWORD"
# Role cua service cung khong can vao database bao tri `postgres`.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres -c 'REVOKE CONNECT ON DATABASE postgres FROM PUBLIC'

# Extension timescaledb cho analytics can superuser - tao o day (idempotent).
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$TIMESCALE_DB" -c 'CREATE EXTENSION IF NOT EXISTS timescaledb'
