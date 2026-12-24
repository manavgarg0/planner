#!/bin/sh
# Double-click this file in Finder to open the Planner.
cd "$(dirname "$0")" || exit 1
if curl -s -o /dev/null --max-time 2 http://127.0.0.1:2027/api/settings; then
  open http://127.0.0.1:2027
else
  exec python3 server.py
fi
