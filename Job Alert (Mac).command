#!/bin/bash
# Double-click to see today's jobs (the first time, it asks a few questions).
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js isn't installed. Install version 20 or newer from https://nodejs.org/ and double-click this again."
  read -r -p "Press Enter to close..."
  exit 1
fi
node bin/job-alert.js "$@"
echo
read -r -p "Press Enter to close..."
