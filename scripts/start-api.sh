#!/usr/bin/env sh
# Start command for the hosted API (Render). Applies pending migrations, fills an empty
# database with demo data once, then starts the server.
set -e
cd "$(dirname "$0")/../packages/database"
./node_modules/.bin/prisma migrate deploy
./node_modules/.bin/tsx src/seed.ts --if-empty
cd ../../apps/api
NODE_ENV=production exec node dist/main.js
