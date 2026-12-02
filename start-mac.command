#!/bin/bash
cd "$(dirname "$0")"
[ -f server/.env ] || { echo "Copy server/.env.example to server/.env and fill it in first."; exit 1; }
[ -d node_modules ] || npm install
[ -d server/node_modules ] || npm --prefix server install
(npm --prefix server run dev &)
npm run dev
