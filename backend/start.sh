#!/bin/sh
set -e

echo "Waiting for PostgreSQL..."
until python -c "
import socket, sys, os
url = os.environ.get('DATABASE_URL', '')
# extract host:port from postgresql+asyncpg://user:pass@host:port/db
at = url.split('@')[-1]
hostport = at.split('/')[0]
host, port = hostport.rsplit(':', 1)
s = socket.socket()
s.settimeout(2)
try:
    s.connect((host, int(port)))
    s.close()
    sys.exit(0)
except Exception:
    sys.exit(1)
" 2>/dev/null; do
  echo "PostgreSQL not ready, retrying in 2s..."
  sleep 2
done

echo "PostgreSQL is ready!"
alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers ${UVICORN_WORKERS:-4}
