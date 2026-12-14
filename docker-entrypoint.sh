#!/bin/sh
set -e

mkdir -p /app/data/uploads

# Ensure SQLite schema is up to date (safe & idempotent on existing mealplanner.db)
./node_modules/.bin/prisma db push --skip-generate

exec node server.js
