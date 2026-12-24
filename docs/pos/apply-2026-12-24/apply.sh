#!/usr/bin/env bash
# Runs 01-preflight -> 02-apply-p0-db-cash-security -> 03-readback against production.
# WRITES TO PRODUCTION (step 02). Always take a fresh backup first!
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <db-host> <db-user> [db-name]"
  exit 1
fi

HOST_NAME="$1"
USER_NAME="$2"
DB_NAME="${3:-postgres}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "$USER_NAME" != *bihgcdceovfettoxmgme* ]]; then
  echo "STOP: UserName is not for project bihgcdceovfettoxmgme"
  exit 1
fi

echo "Running READ-ONLY preflight on $HOST_NAME..."
PGCLIENTENCODING=UTF8 psql --no-psqlrc --pset=pager=off --set=ON_ERROR_STOP=1 \
  --host="$HOST_NAME" --port=5432 --username="$USER_NAME" --dbname="$DB_NAME" \
  --file="$SCRIPT_DIR/01-preflight.sql"

echo ""
echo "Verify every preflight row above returned ok = t."
read -r -p "Type APPLY to run 02-apply-p0-db-cash-security.sql on production: " CONFIRM
if [[ "$CONFIRM" != "APPLY" ]]; then
  echo "Cancelled — nothing was changed."
  exit 0
fi

PGCLIENTENCODING=UTF8 psql --no-psqlrc --pset=pager=off --set=ON_ERROR_STOP=1 \
  --host="$HOST_NAME" --port=5432 --username="$USER_NAME" --dbname="$DB_NAME" \
  --command='\echo === 02-apply-p0-db-cash-security.sql' \
  --file="$SCRIPT_DIR/02-apply-p0-db-cash-security.sql" \
  --command='\echo === 03-readback.sql' \
  --file="$SCRIPT_DIR/03-readback.sql"

echo "Finished. Confirm every row under 03-readback.sql returned ok = t."
